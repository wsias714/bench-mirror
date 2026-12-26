import { setInboxMarks } from "./lib/status.ts";
import { useCallback, useEffect, useRef, useState } from "react";
import { SNAPSHOT_PATH } from "./config.ts";
import { resetApp } from "./Boundary.tsx";
import {
  describeError, dropboxRemote, finishAuthFromUrl, finishAuthWithCode, getAppKey,
  isAuthError, isConnected, setAppKey, signOut, startAuth,
} from "./lib/dropbox.ts";
import { loadCached, saveCached } from "./lib/store.ts";
import { startTab } from "./lib/tabs.ts";
import { localTime, parseSnapshot, pill, tabBadge } from "./lib/snapshot.ts";
import type { Card, Housekeeping, PassRow, Snapshot, Thread } from "./lib/snapshot.ts";
import HomeschoolView from "./Homeschool.tsx";
import TwmView from "./Twm.tsx";
import StateView from "./State.tsx";
import TodayView, { Empty, WeekView, shortDate } from "./Today.tsx";
import { useAskSync } from "./Ask.tsx";
import { sendAnswer } from "./lib/sendAnswer.ts";
import { openFeedback } from "./feedback.ts";
import QuickAddSheet from "./QuickAdd.tsx";
import UndoBar from "./UndoBar.tsx";

type Tab = "today" | "deck" | "week" | "school" | "twm" | "threads" | "state" | "more";
/** The bar at the bottom (Wade 12-25). What he opens less often is one tap further, under More. */
const BAR: [Tab, string][] = [["today", "Today"], ["week", "Week"], ["twm", "TWM"], ["school", "School"], ["more", "More"]];
const UNDER_MORE: [Tab, string][] = [["state", "State"], ["threads", "Projects"], ["deck", "Deck"]];
const TABS = [...BAR, ...UNDER_MORE];

const readCached = (): Snapshot | null => {
  const t = loadCached();
  if (!t) return null;
  try {
    return parseSnapshot(t);
  } catch {
    return null;
  }
};

const CardRow = ({ c }: { c: Card }) => (
  <div className="card">
    <div className="t">{c.title}</div>
    <div className="meta"><span className="chip">{c.outcome || c.kind}</span>{c.domain} · {c.created}</div>
    {c.will ? <div className="meta">Approving will: {c.will}</div> : null}
  </div>
);
const ThreadRow = ({ t }: { t: Thread }) => (
  <div className={`card${t.needs_you ? " need" : ""}`}>
    <div className="t">{t.title}</div>
    <div className="meta"><span className="chip">{t.project}</span>{t.status}{t.needs_you ? " · needs you" : ""}</div>
  </div>
);
/** Live threads under their area, with the projects that have nothing open named in one line (Wade, 12-26). */
const ByArea = ({ t }: { t: Snapshot["threads"] }) => {
  if (!t.areas?.length) return t.items.length ? <>{t.items.map((x, i) => <ThreadRow key={i} t={x} />)}</> : <Empty text="No live threads." />;
  const rest = t.items.filter((x) => !t.areas!.some((a) => a.name === x.area));
  return (
    <>
      {t.areas.map((a) => {
        const here = t.items.filter((x) => x.area === a.name);
        const projects = a.projects ?? [];
        return (
          <section key={a.name}>
            <h3>{a.name}</h3>
            {projects.map((p) => (
              <div key={p.key}>
                {here.filter((x) => x.project === p.key).map((x, i) => <ThreadRow key={i} t={x} />)}
                {p.next ? <p className="meta">Next: {p.next}{p.stale ? " (page out of date)" : ""}</p> : null}
              </div>
            ))}
            {here.filter((x) => !projects.some((p) => p.key === x.project)).map((x, i) => <ThreadRow key={i} t={x} />)}
            {a.quiet.length ? <p className="meta">Nothing open: {a.quiet.join(", ")}</p> : null}
          </section>
        );
      })}
      {rest.map((x, i) => <ThreadRow key={i} t={x} />)}
    </>
  );
};
/** One line per thread the keep-moving pass started. A moved-on thread says so instead of repeating an old outcome. */
const PassCard = ({ r }: { r: PassRow }) => (
  <div className={`card${r.state === "needs you" ? " need" : ""}`}>
    <div className="t">{r.title}</div>
    <div className="meta">
      <span className="chip">{r.state}</span>
      {r.moved_on ? `as of ${shortDate(r.since)}; thread active since, see the email or open the thread` : r.since ? shortDate(r.since) : ""}
    </div>
  </div>
);
/** The briefing's "Needs your OK" items, same numbers as the email. Read-only here: the Today tab has their buttons. */
const HkCard = ({ h }: { h: Housekeeping }) => (
  <>
    <h3>AI housekeeping: needs your OK (as of {shortDate(h.day)})</h3>
    {h.items.map((x) => (
      <div key={x.n} className="card">
        <div className="t">{x.n}. {x.title}</div>
        <div className="meta"><span className="chip">{x.verdict}</span>{x.change}</div>
      </div>
    ))}
    <div className="stats">
      {h.more ? `${h.more} more waiting · ` : ""}{h.stale ? `${h.stale} outdated dropped · ` : ""}{h.fixed ? `${h.fixed} fixed overnight · ` : ""}
      decide them on Today, under System upkeep
    </div>
  </>
);
function Body({ tab, s, now, go }: { tab: Tab; s: Snapshot; now: number; go: (t: Tab) => void }) {
  setInboxMarks(s.inbox);                 // before any card draws: what Bench holds or refused
  if (tab === "state") return <StateView s={s} now={now} />;
  if (tab === "today") return <TodayView s={s} now={now} send={sendAnswer} can={isConnected()} go={go} />;
  if (tab === "deck") return s.deck.length ? <>{s.deck.map((c) => <CardRow key={c.id} c={c} />)}</> : <Empty text="Deck is clear." />;
  if (tab === "week") return <WeekView s={s} now={now} send={sendAnswer} can={isConnected()} />;
  if (tab === "school") return <HomeschoolView h={s.homeschool} send={sendAnswer} can={isConnected()} />;
  if (tab === "threads") {
    return (
      <>
        <div className="stats"><b>{s.threads.needs_you}</b> waiting on you · as of {localTime(s.threads.as_of) || "?"}</div>
        {s.threads.error && <p className="err">{s.threads.error}</p>}
        {s.threads.housekeeping?.items.length ? <HkCard h={s.threads.housekeeping} /> : null}
        {s.threads.pass?.length ? (
          <>
            <h3>Started by the keep-moving pass</h3>
            {s.threads.pass.map((r, i) => <PassCard key={i} r={r} />)}
            <h3>All live threads</h3>
          </>
        ) : null}
        <ByArea t={s.threads} />
      </>
    );
  }
  return <TwmView t={s.twm} send={sendAnswer} can={isConnected()} needs={s.needs?.twm_items ?? []} now={now} />;
}

const needsOf = (s: Snapshot | null): number | null => (s?.needs?.available ? s.needs.count ?? 0 : null);
const lsNum = (k: string): number | null => {
  try { const v = localStorage.getItem(k); const n = v == null || v === "" ? NaN : Number(v); return Number.isFinite(n) ? n : null; } catch { return null; }
};
const lsGet = (k: string): string | null => { try { return localStorage.getItem(k); } catch { return null; } };
/** Open where the news is (Bench REVIEW-nav proposal 6): Today after an hour away or when Needs went up. */
const openingTab = (needs: number | null): Tab => startTab({
  tabs: TABS.map(([k]) => k), saved: lsGet("bm-tab"), leftAt: lsNum("bm-left"), seenNeeds: lsNum("bm-needs-seen"), needs, now: Date.now(),
}) as Tab;

export default function App() {
  const [snap, setSnap] = useState<Snapshot | null>(readCached);
  const [tab, setTab] = useState<Tab>(() => openingTab(needsOf(snap)));
  const snapRef = useRef(snap);
  snapRef.current = snap;
  // Armed by an open or a return to the app; only the load started after it may settle the tab, and only by moving
  // to Today (never away from where he is), unless he picks a tab first.
  const resuming = useRef(true);
  const picked = useRef(false);
  const [fromCache, setFromCache] = useState(true);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [connected, setConnected] = useState(isConnected());
  const [sheet, setSheet] = useState(false);
  const [adding, setAdding] = useState(false);
  const [now, setNow] = useState(Date.now());

  const load = useCallback(async () => {
    if (!isConnected()) return;
    setLoading(true);
    const settle = resuming.current;
    resuming.current = false;
    try {
      const f = await dropboxRemote().read(SNAPSHOT_PATH);
      if (!f) throw new Error("No snapshot.json in the app folder yet. Bench writes one every 15 minutes.");
      const parsed = parseSnapshot(f.text);
      saveCached(f.text);
      setSnap(parsed);
      if (settle && !picked.current && openingTab(needsOf(parsed)) === TABS[0][0]) setTab(TABS[0][0]);
      setFromCache(false);
      setError("");
    } catch (e) {
      setError(isAuthError(e) ? "Dropbox login expired. Open Settings and tap Log in to Dropbox again." : describeError(e));
      setFromCache(true);
    } finally {
      setLoading(false);
      setNow(Date.now());
    }
  }, []);

  useEffect(() => {
    void (async () => {
      try {
        if ((await finishAuthFromUrl()) === "connected") setConnected(true);
      } catch (e) {
        setError(describeError(e));
      }
      void load();
    })();
    const onVis = () => {
      if (document.visibilityState === "visible") {
        resuming.current = true;
        picked.current = false;
        void load();
      } else {
        try {
          localStorage.setItem("bm-left", String(Date.now()));
          const n = needsOf(snapRef.current);
          if (n != null) localStorage.setItem("bm-needs-seen", String(n));
        } catch { /* ignore */ }
      }
    };
    document.addEventListener("visibilitychange", onVis);
    const tick = setInterval(() => setNow(Date.now()), 30000);
    const poll = setInterval(() => { if (document.visibilityState === "visible") void load(); }, 5 * 60000);
    return () => { document.removeEventListener("visibilitychange", onVis); clearInterval(tick); clearInterval(poll); };
  }, [load]);

  useAskSync(snap);
  const p = pill({ connected, loading, error, snap, fromCache }, now);
  const pick = (t: Tab) => { picked.current = true; setTab(t); window.scrollTo(0, 0); try { localStorage.setItem("bm-tab", t); } catch { /* ignore */ } };

  return (
    <div className="app">
      <div className="top">
        <h1>{TABS.find(([k]) => k === tab)?.[1]}</h1>
        <button className={`pill ${p.kind}`} onClick={() => (connected ? void load() : setSheet(true))} aria-label={`Refresh. ${p.text}`}><span className="dot" />{p.text}</button>
        {connected && snap?.inbox?.accepts?.includes("quick_add") ? <button className="primary plus" aria-label="Add a task" onClick={() => setAdding(true)}>+</button> : null}
      </div>
      {error && connected && <p className="err">{error}</p>}
      <nav className="tabs" aria-label="Screens">
        {BAR.map(([k, label]) => {
          const on = tab === k || (k === "more" && under(tab)), n = k === "more" ? UNDER_MORE.reduce((a, [u]) => a + tabBadge(snap, u), 0) : tabBadge(snap, k);
          return <button key={k} aria-current={on ? "page" : undefined} className={on ? "on" : ""} onClick={() => pick(k)}>{label}{n ? <sup>{n}</sup> : null}</button>;
        })}
      </nav>
      {tab === "more" ? <MoreView snap={snap} go={pick} settings={() => setSheet(true)} /> : snap ? <Body tab={tab} s={snap} now={now} go={pick} /> : <Empty text={connected ? "Loading…" : "Open Settings to connect Dropbox."} />}
      <UndoBar />
      {adding && <QuickAddSheet onClose={() => setAdding(false)} />}
      {sheet && <Settings fb={snap?.your_feedback} onClose={() => setSheet(false)} onChange={() => { setConnected(isConnected()); void load(); }}
        onForget={() => { setSnap(null); setConnected(false); setError(""); setSheet(false); }} />}
    </div>
  );
}

const under = (t: Tab) => UNDER_MORE.some(([k]) => k === t);

/** The rest of the app, one tap each. The Deck is listed only when it holds something. */
function MoreView({ snap, go, settings }: { snap: Snapshot | null; go: (t: Tab) => void; settings: () => void }) {
  return (
    <div className="morelist">
      {UNDER_MORE.filter(([k]) => k !== "deck" || snap?.deck.length).map(([k, label]) => (
        <button key={k} onClick={() => go(k)}>{label}{tabBadge(snap, k) ? <sup>{tabBadge(snap, k)}</sup> : null}</button>))}
      <button onClick={openFeedback}>Send feedback</button>
      <button onClick={settings}>Settings</button>
    </div>
  );
}

/** What happened to each Feedback tap, across his apps (Bench REVIEW-feedback-loop 3). Read only. */
function YourFeedback({ fb }: { fb?: Snapshot["your_feedback"] }) {
  if (!fb?.available) return null;
  const items = fb.items ?? [];
  return (
    <details className="more">
      <summary>Your feedback ({items.length})</summary>
      {items.map((it, i) => (
        <div className="card" key={i}>
          <div className="meta"><span className="chip">{it.app}</span>{it.state} · sent {it.sent}</div>
          <div>{it.text}</div>
        </div>))}
      {!items.length && <div className="meta">Nothing sent in the last 30 days.</div>}
      {fb.hidden ? <div className="meta">{fb.hidden} more on the desktop</div> : null}
    </details>
  );
}

function Settings({ fb, onClose, onChange, onForget }: { fb?: Snapshot["your_feedback"]; onClose: () => void; onChange: () => void; onForget: () => void }) {
  const [key, setKey] = useState(getAppKey());
  const [code, setCode] = useState("");
  const [authUrl, setAuthUrl] = useState("");
  const [msg, setMsg] = useState("");
  const connected = isConnected();
  // An expired login: run the login again over the stored one. Nothing on this device is cleared.
  const [again, setAgain] = useState(false);

  const go = async () => {
    setAppKey(key);
    try { window.location.href = await startAuth(false); } catch (e) { setMsg(describeError(e)); }
  };
  const manual = async () => {
    setAppKey(key);
    try { setAuthUrl(await startAuth(true)); } catch (e) { setMsg(describeError(e)); }
  };
  const forget = async () => {
    setMsg("Signing out…");
    await signOut();
    onForget();
  };
  const finish = async () => {
    try { await finishAuthWithCode(code); setMsg("Connected."); onChange(); onClose(); } catch (e) { setMsg(describeError(e)); }
  };

  return (
    <div className="scrim" onClick={onClose}>
      <div className="sheet" onClick={(e) => e.stopPropagation()}>
        <h2>Settings</h2>
        <YourFeedback fb={fb} />
        <p className="note">This app reads what Bench writes to your private Dropbox app folder. Each tap goes back as a new file there, and Bench applies it within 15 minutes.</p>
        <label className="field">Dropbox app key
          <input value={key} onChange={(e) => setKey(e.target.value)} autoCapitalize="off" autoCorrect="off" spellCheck={false} placeholder="from the Dropbox app console" />
        </label>
        {connected && <button onClick={() => setAgain(!again)}>{again ? "Cancel" : "Log in to Dropbox again"}</button>}
        {(!connected || again) && (
          <>
            <button className="primary" disabled={!key.trim()} onClick={() => void go()}>Connect Dropbox</button>
            <p className="note">If Dropbox doesn't return you to the app, use a code instead:</p>
            <button disabled={!key.trim()} onClick={() => void manual()}>Get a code</button>
            {authUrl && <p className="note"><a href={authUrl} target="_blank" rel="noreferrer">Open Dropbox, then paste the code below</a></p>}
            <input value={code} onChange={(e) => setCode(e.target.value)} placeholder="Paste code" autoCapitalize="off" autoCorrect="off" spellCheck={false} />
            <button disabled={!code.trim()} onClick={() => void finish()}>Finish with code</button>
          </>
        )}
        {connected && <button className="danger" onClick={() => void forget()}>Sign out / forget this device</button>}
        {msg && <p className="note">{msg}</p>}
        <p className="note">build {__BUILD__}</p>
        <button onClick={() => void resetApp()}>Reset app (keeps Dropbox login)</button>
        <button onClick={onClose}>Close</button>
      </div>
    </div>
  );
}
