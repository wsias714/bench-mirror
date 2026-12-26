import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { describeError, dropboxRemote, isConnected } from "./lib/dropbox.ts";
import { askCard, startThread } from "./lib/inbox.ts";
import { THREADS_PATH, anyWaiting, parseSource, parseThreads, prunePending, sourcePath, split, turnLine, turnsOf } from "./lib/ask.ts";
import type { AskDo, Pending, Source, Threads, Turn } from "./lib/ask.ts";
import { parseAdded, pruneAdds } from "./lib/quickadd.ts";
import type { Added, QuickPayload } from "./lib/quickadd.ts";
import { phoneLink } from "./lib/snapshot.ts";
import type { Sender } from "./Answer.tsx";
import { outbox } from "./lib/sendAnswer.ts";

/* One store for every card: the conversations file, what was just sent, and whether this Bench answers questions at all. */
const KEY = "bm-asks";
const POLL_MS = 20_000;
const ADDS = "bm-adds";
const readList = <T,>(key: string): T[] => { try { const v: unknown = JSON.parse(localStorage.getItem(key) || "[]"); return Array.isArray(v) ? (v as T[]) : []; } catch { return []; } };
/* `added` and `sent` are the "+" box: what Bench filed, and what this phone sent about it that Bench has not done yet. */
let store: { on: boolean; threads: Threads; pending: Pending[]; added: Added[]; sent: QuickPayload[] } =
  { on: false, threads: {}, pending: readList<Pending>(KEY), added: [], sent: readList<QuickPayload>(ADDS) };
const subs = new Set<() => void>();
const put = (n: Partial<typeof store>) => {
  store = { ...store, ...n };
  try { localStorage.setItem(KEY, JSON.stringify(store.pending)); localStorage.setItem(ADDS, JSON.stringify(store.sent)); } catch { /* per-viewer convenience only */ }
  subs.forEach((f) => f());
};
/* An undone question never left the phone, so it stops showing as waiting. */
outbox.subscribe((u) => { if (u) put({ pending: store.pending.filter((p) => p.id !== u.p.id), sent: store.sent.filter((p) => p.id !== u.p.id) }); });
const useStore = () => useSyncExternalStore((f) => { subs.add(f); return () => subs.delete(f); }, () => store);

async function loadThreads() {
  if (!isConnected()) return;
  try {
    const f = await dropboxRemote().read(THREADS_PATH);
    const threads = f ? parseThreads(f.text) : {};
    const added = f ? parseAdded(f.text) : [];
    put({ threads, pending: prunePending(store.pending, threads), added, sent: pruneAdds(store.sent, added) });
  } catch { /* the last copy stays; the snapshot's own error line already says when Dropbox is unreachable */ }
}

/** Called once by App: reads the conversations with each new snapshot, and every 20 seconds while an answer is on its way. */
export function useAskSync(snap: { generated_at: string; inbox?: { accepts?: string[] } } | null) {
  const on = !!snap?.inbox?.accepts?.includes("ask");
  const { threads, pending, sent } = useStore();
  const waiting = on && (anyWaiting(threads, pending) || sent.length > 0);
  useEffect(() => { put({ on }); if (on) void loadThreads(); }, [on, snap]);
  useEffect(() => {
    if (!waiting) return;
    const t = setInterval(() => { if (document.visibilityState === "visible") void loadThreads(); }, POLL_MS);
    return () => clearInterval(t);
  }, [waiting]);
}
/** False with an older Bench: the comment box then files a plain note, as before. */
export const useAskOn = () => useStore().on;
export const useAdded = () => { const { added, sent } = useStore(); return { added, sent }; };
export const addSent = (p: QuickPayload) => put({ sent: [...store.sent, p] });

/** The two things a typed line can do on a card. `bare` leaves out the thread button (TWM's cards). */
export function AskSend({ id, text, send, bare, label = "Send", onSent }: { id: string; text: string; send: Sender; bare?: boolean; label?: string; onSent: () => void }) {
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const go = async (what: AskDo) => {
    const p = what === "ask" ? askCard(id, text) : startThread(id, text);
    setBusy(true); setErr("");
    const m = await send(p);
    setBusy(false);
    if (m) { setErr(m); return; }
    put({ pending: [...store.pending, { id: p.id, card: id, do: what, q: text.trim(), at: p.created }] });
    onSent();
  };
  return (
    <>
      <button className={bare ? "" : "primary"} disabled={busy || !text.trim()} onClick={() => void go("ask")}>{label}</button>
      {bare ? null : <button disabled={busy} onClick={() => void go("thread")}>Have a thread do it</button>}
      {err && <div className="err ask-err">{err}</div>}
    </>
  );
}

const TurnRow = ({ t }: { t: Turn }) => (
  <div className="ask-turn">
    <div className="ask-q">{t.q || "Have a thread do it"}</div>
    {t.a ? <div className="ask-a">{t.a}</div> : <div className={t.state === "refused" || t.state === "failed" ? "err" : "meta"} role="status">{turnLine(t)}</div>}
    {phoneLink(t.link ?? "") ? <a className="btn" href={t.link} target="_blank" rel="noopener noreferrer">Open thread</a> : null}
  </div>
);

/** The conversation on one card, newest last; more than two turns fold. */
export function AskThread({ id }: { id: string }) {
  const { on, threads, pending } = useStore();
  const all = on ? turnsOf(id, threads, pending) : [];
  if (!all.length) return null;
  const old = all.slice(0, -2);
  return (
    <div className="ask">
      {old.length ? <details className="need-details"><summary>Earlier ({old.length})</summary>{old.map((t) => <TurnRow key={t.id} t={t} />)}</details> : null}
      {all.slice(-2).map((t) => <TurnRow key={t.id} t={t} />)}
    </div>
  );
}

/** The Source button's panel state, so the button can sit in the card's row and the panel under it. */
export function SourcePanel({ id }: { id: string }) {
  const [s, setS] = useState<Source | null>(null);
  const [msg, setMsg] = useState("Loading…");
  const [pick, setPick] = useState<{ section: number; hit: string } | null>(null);
  const mark = useRef<HTMLElement>(null);
  useEffect(() => {
    let live = true;
    dropboxRemote().read(sourcePath(id)).then((f) => {
      if (!live) return;
      const got = f ? parseSource(f.text) : null;
      setS(got);
      if (!got) setMsg("Nothing here yet. Bench adds a new card's sources within 15 minutes; a card that may name a patient stays at the desk.");
    }).catch((e: unknown) => { if (live) setMsg(describeError(e)); });
    return () => { live = false; };
  }, [id]);
  useEffect(() => { if (pick) mark.current?.scrollIntoView({ block: "center" }); }, [pick]);
  if (!s) return <div className="meta">{msg}</div>;
  const left = [s.no_mail ? "Emails are never shown on NCPT cards." : "", s.left_out ? `${s.left_out} held back at the desk.` : "", s.unread.length ? `Could not read: ${s.unread.join(", ")}.` : ""].filter(Boolean).join(" ");
  const alone = s.figures.filter((f) => !f.found.length).map((f) => f.text);
  return (
    <div className="src">
      {s.figures.filter((f) => f.found.length).map((f, i) => (
        <div className="src-fig" key={i}>
          <b>{f.text}</b>
          {f.found.map((x, k) => (
            <button key={k} onClick={() => setPick({ section: x.section, hit: x.hit })}>
              <span className="meta">{s.sections[x.section]?.title}{x.exact ? "" : " (rounded)"}</span>{x.quote}
            </button>
          ))}
        </div>))}
      {alone.length ? <div className="meta src-alone">Only on the card: {alone.join(" · ")}</div> : null}
      {s.sections.map((x, i) => {
        const [a, hit, b] = split(x.text, pick?.section === i ? pick.hit : "");
        return (
          <details className="need-details" key={i} open={pick?.section === i || undefined}>
            <summary><span>{x.title}<span className="meta">{[x.from, x.date].filter(Boolean).join(" · ")}</span></span></summary>
            <div className={`src-text${x.kind === "rows" ? " rows" : ""}`}>{a}{hit ? <mark ref={mark}>{hit}</mark> : null}{b}</div>
          </details>);
      })}
      {left ? <div className="meta">{left}</div> : null}
    </div>
  );
}
