import { useCallback, useEffect, useRef, useState } from "react";
import { SNAPSHOT_PATH } from "./config.ts";
import { resetApp } from "./Boundary.tsx";
import {
  describeError, dropboxRemote, finishAuthFromUrl, finishAuthWithCode, getAppKey,
  isAuthError, isConnected, setAppKey, signOut, startAuth,
} from "./lib/dropbox.ts";
import { loadCached, saveCached } from "./lib/store.ts";
import { startTab } from "./lib/tabs.ts";
import { agoLabel, ageMinutes, localTime, aheadLine, decisionLine, handledLine, dueLabel, needsSummary, parseSnapshot, todayMore, pill, putOff, settled, splitNeeds, tabBadge } from "./lib/snapshot.ts";
import type { Card, Ev, Housekeeping, Needs, PassRow, PutOff, Snapshot, Thread } from "./lib/snapshot.ts";
import HomeschoolView from "./Homeschool.tsx";
import TwmView from "./Twm.tsx";
import StateView from "./State.tsx";
import CardNotes from "./CardNotes.tsx";
import NeedCardRow, { HiddenKinds } from "./NeedCard.tsx";
import type { Sender } from "./Answer.tsx";
import { sendAnswer } from "./lib/sendAnswer.ts";
import { openFeedback } from "./feedback.ts";
import UndoBar from "./UndoBar.tsx";
import { taskKey } from "./RowActions.tsx";
import { useSent } from "./Answer.tsx";
import { rowLater, sentKey } from "./lib/inbox.ts";

type Tab = "today" | "deck" | "week" | "school" | "twm" | "threads" | "state";
const TABS: [Tab, string][] = [["today", "Today"], ["state", "State"], ["deck", "Deck"], ["week", "Week"], ["school", "School"], ["twm", "TWM"], ["threads", "Projects"]];

const readCached = (): Snapshot | null => {
  const t = loadCached();
  if (!t) return null;
  try {
    return parseSnapshot(t);
  } catch {
    return null;
  }
};

/** Rows and cards he finished or put off leave the screen at once; one still listed after a full Bench pass comes back. */
function useGone(generated: string) {
  const { at } = useSent();
  const gone = (keys: string[]) => keys.some((k) => { const t = at(k); return t > 0 && !settled(t, generated); });
  return {
    row: (e: { id: string }) => gone([taskKey(e)]),
    card: (c: { id: string; row?: string }) => gone([taskKey(c), sentKey("d", "act", c.id), sentKey("d", "mute", c.id)]),
  };
}

/** What he put off, each with a way back. */
function PutOffList({ list, send, can }: { list: PutOff[]; send: Sender; can: boolean }) {
  const { waiting, mark } = useSent();
  const [err, setErr] = useState("");
  if (!list.length) return null;
  const back = async (x: PutOff) => { const m = await send(rowLater(x.id, "")); if (m) setErr(m); else mark(sentKey("d", "back", x.id)); };
  return (
    <details className="need-upkeep">
      <summary className="meta"><b>Put off ({list.length})</b></summary>
      {list.map((x) => (
        <div className="need-hidden" key={x.id}>
          <span>{x.title} <span className="meta">until {shortDate(x.until)}</span></span>
          {waiting(sentKey("d", "back", x.id)) ? <span className="meta">Coming back</span> : can ? <button onClick={() => void back(x)}>Show now</button> : null}
        </div>))}
      {err && <div className="err">{err}</div>}
    </details>
  );
}

function EventRow({ e, send, can }: { e: Ev; send: Sender; can: boolean }) {
  return (
    <div className="card">
      <div className="t">{e.title}</div>
      <div className="meta"><span className="chip">{e.domain}</span>{e.days !== null && e.days < 0 ? <span className="bad">{dueLabel(e.days)}</span> : dueLabel(e.days)} · {e.due}{e.respaced_from ? ` (moved from ${e.respaced_from})` : ""}</div>
      <CardNotes e={e} send={send} can={can} />
    </div>
  );
}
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
const shortDate = (iso: string) => {
  const d = new Date(`${iso}T12:00:00`);
  return Number.isNaN(d.getTime()) ? "" : d.toLocaleDateString("en-US", { month: "short", day: "numeric" });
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
const Empty = ({ text }: { text: string }) => <div className="empty">{text}</div>;
/** His items on top; the system's own upkeep under one collapsed row (REVIEW-nav 2). */
const NeedsBlock = ({ n, now, go }: { n: Needs; now: number; go?: (t: Tab) => void }) => {
  const { life, projects, upkeep } = splitNeeds(n);
  const row = (c: NonNullable<Needs["items"]>[number]) => <NeedCardRow key={c.id} c={c} now={now} send={sendAnswer} can={isConnected()} go={go} />;
  return (
    <>
      <h2>Needs you</h2>
      <div className="stats">{needsSummary(n)}</div>
      {life.map(row)}
      {projects.map((p) => (
        <details key={p.title} className="need-upkeep" open>
          <summary className="meta"><b>{p.title}</b> · open project · {p.steps.length} step{p.steps.length === 1 ? "" : "s"}</summary>
          {p.steps.map(row)}
        </details>
      ))}
      {upkeep.length ? (
        <details className="need-upkeep">
          <summary className="meta"><b>System upkeep ({upkeep.length})</b> · the machine's own housekeeping</summary>
          {upkeep.map(row)}
        </details>
      ) : null}
      {!(n.items ?? []).length && !n.private && !n.more && !n.desk_only ? <Empty text="Nothing waits on you." /> : null}
      {n.decided?.length ? (
        <details className="need-upkeep">
          <summary className="meta"><b>Your recent choices ({n.decided.length})</b> · from the phone or the desk, last 7 days</summary>
          {n.decided.map((d, i) => <div key={i} className={d.ok ? "meta" : "err"}>{d.at.slice(5, 10)} · {d.by} · {decisionLine(d)}</div>)}
        </details>
      ) : null}
      {n.ahead?.length ? (
        <details className="need-upkeep" open>
          <summary className="meta"><b>About to slip ({n.ahead.length})</b> · due soon with nothing moving it</summary>
          {n.ahead.map((a, i) => <div key={i} className="err">{aheadLine(a)}</div>)}
        </details>
      ) : null}
      {n.handled?.length ? (
        <details className="need-upkeep">
          <summary className="meta"><b>Handled overnight ({n.handled.length})</b> · from your notes, last 3 days</summary>
          {n.handled.map((h, i) => <div key={i} className="meta">{h.at.slice(5, 10)} · {handledLine(h)}</div>)}
        </details>
      ) : null}
      {n.muted?.length ? <HiddenKinds list={n.muted} send={sendAnswer} can={isConnected()} /> : null}
      {n.levels_digest ? <div className="meta">{n.levels_digest}</div> : null}
    </>
  );
};

function Body({ tab, s, now, go }: { tab: Tab; s: Snapshot; now: number; go: (t: Tab) => void }) {
  const gone = useGone(s.generated_at);
  if (tab === "state") return <StateView s={s} now={now} />;
  if (tab === "today") {
    const c = s.today.counts;
    const top = s.today.top.filter((e) => !gone.row(e)), rest = s.today.outstanding.filter((e) => !gone.row(e));
    return (
      <>
        {s.needs?.available ? <NeedsBlock n={{ ...s.needs, items: (s.needs.items ?? []).filter((x) => !gone.card(x)) }} now={now} go={go} /> : null}
        <div className="stats"><b>{c.overdue}</b> overdue · <b>{c.upcoming}</b> upcoming · {c.active} active</div>
        <h2>Top of the list</h2>
        {top.length ? top.map((e) => <EventRow key={e.id} e={e} send={sendAnswer} can={isConnected()} />) : <Empty text="Nothing ranked today." />}
        <h2>Remaining (oldest first)</h2>
        {rest.length ? rest.map((e) => <EventRow key={e.id} e={e} send={sendAnswer} can={isConnected()} />) : <Empty text={todayMore(s.today) ? "The rest is on the desktop." : "Nothing else waiting."} />}
        {todayMore(s.today) ? <div className="stats">{todayMore(s.today)}</div> : null}
        <PutOffList list={putOff(s)} send={sendAnswer} can={isConnected()} />
      </>
    );
  }
  if (tab === "deck") return s.deck.length ? <>{s.deck.map((c) => <CardRow key={c.id} c={c} />)}</> : <Empty text="Deck is clear." />;
  const week = s.week.filter((e) => !gone.row(e));
  if (tab === "week") return week.length ? <>{week.map((e) => <EventRow key={e.id} e={e} send={sendAnswer} can={isConnected()} />)}</> : <Empty text="No deadlines in the next 7 days." />;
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
        {s.threads.items.length ? s.threads.items.map((t, i) => <ThreadRow key={i} t={t} />) : <Empty text="No live threads." />}
      </>
    );
  }
  return <TwmView t={s.twm} send={sendAnswer} can={isConnected()}
    needs={(s.needs?.twm_items ?? []).map((c) => <NeedCardRow key={c.id} c={c} now={now} send={sendAnswer} can={isConnected()} go={go} />)} />;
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

  const p = pill({ connected, loading, error, snap, fromCache }, now);
  const pick = (t: Tab) => { picked.current = true; setTab(t); try { localStorage.setItem("bm-tab", t); } catch { /* ignore */ } };

  return (
    <div className="app">
      <div className="top">
        <div>
          <h1>Bench</h1>
          <p className="sub">{snap ? `as of ${agoLabel(ageMinutes(snap, now))}` : ""}</p>
        </div>
        <div className="top-r">
          <button className={`pill ${p.kind}`} onClick={() => (connected ? void load() : setSheet(true))} aria-label="Refresh"><span className="dot" />{p.text}</button>
          <button onClick={() => setSheet(true)} aria-label="Settings">⚙</button>
        </div>
      </div>
      {error && connected && <p className="err">{error}</p>}
      <nav className="tabs" role="tablist">
        {TABS.map(([k, label]) => (
          <button key={k} role="tab" aria-selected={tab === k} className={tab === k ? "on" : ""} onClick={() => pick(k)}>
            {label}{tabBadge(snap, k) ? <sup>{tabBadge(snap, k)}</sup> : null}
          </button>
        ))}
      </nav>
      {snap ? <Body tab={tab} s={snap} now={now} go={pick} /> : <Empty text={connected ? "Loading…" : "Open Settings to connect Dropbox."} />}
      <UndoBar />
      {sheet && <Settings fb={snap?.your_feedback} onClose={() => setSheet(false)} onChange={() => { setConnected(isConnected()); void load(); }}
        onForget={() => { setSnap(null); setConnected(false); setError(""); setSheet(false); }} />}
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
        <button className="primary" onClick={openFeedback}>Send feedback</button>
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
