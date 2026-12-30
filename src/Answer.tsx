import { useEffect, useState } from "react";
import { isWaiting, pruneSent, queueAcceptDefault, queueAnswer, sentKey } from "./lib/inbox.ts";
import type { Payload, Sent } from "./lib/inbox.ts";
import { outbox } from "./lib/sendAnswer.ts";
import type { Twm } from "./lib/snapshot.ts";
import { isPending, stateMark } from "./lib/status.ts";
import type { Mark } from "./lib/status.ts";

/** Send one payload; resolves to "" on success or a readable message. */
export type Sender = (p: Payload) => Promise<string>;

const SENT_KEY = "bm-sent";
const loadSent = (): Sent => {
  try { return pruneSent(JSON.parse(localStorage.getItem(SENT_KEY) || "{}") as Sent); } catch { return {}; }
};
const saveSent = (s: Sent) => { try { localStorage.setItem(SENT_KEY, JSON.stringify(s)); } catch { /* per-viewer convenience only */ } };

// An undone tap: its marks come off and its text comes back before any card looks again (this runs first).
outbox.subscribe((h) => {
  if (!h) return;
  saveSent(Object.fromEntries(Object.entries(loadSent()).filter(([k]) => !h.marks.includes(k))));
  try { h.drafts.forEach(([k, raw]) => localStorage.setItem(k, raw)); } catch { /* ignore */ }
});

/** Answers sent from this phone and not yet seen in a snapshot. One Undo brings each card back as it was. */
export function useSent() {
  const [sent, setSent] = useState<Sent>(loadSent);
  useEffect(() => {
    const off = outbox.subscribe((h) => setSent((s) => ({ ...Object.fromEntries(Object.entries(s).filter(([k]) => !h?.marks.includes(k))), ...loadSent() })));
    return () => { off(); };
  }, []);
  // Every card holds its own copy, so add to what is stored or one card's save drops another's mark.
  const mark = (key: string) => {
    const n = { ...loadSent(), [key]: Date.now() };
    saveSent(n); outbox.noteMark(key);
    setSent((s) => ({ ...s, ...n }));
  };
  const at = (key: string) => (isWaiting(sent, key) ? sent[key] : 0);
  return { waiting: (key: string) => isPending(key, at(key)), at, mark };
}

/** useState that keeps its value in localStorage per entry, so a half-typed answer survives leaving the app.
    Pass "" as the key to skip storage. A per-viewer convenience only: reads and writes never throw. */
export function useDraft<T>(key: string, empty: T): [T, (v: T) => void, () => void] {
  const full = `bm-draft:${key}`;
  const read = (): T => { try { const r = localStorage.getItem(full); return r ? (JSON.parse(r) as T) : empty; } catch { return empty; } };
  const [v, setV] = useState<T>(read);
  useEffect(() => { setV(read()); }, [full]); // eslint-disable-line react-hooks/exhaustive-deps
  const set = (n: T) => { setV(n); try { if (JSON.stringify(n) === JSON.stringify(empty)) localStorage.removeItem(full); else localStorage.setItem(full, JSON.stringify(n)); } catch { /* ignore */ } };
  useEffect(() => {
    const off = outbox.subscribe((h) => { if (h?.drafts.some(([k]) => k === full)) setV(read()); });
    return () => { off(); };
  }, [full]); // eslint-disable-line react-hooks/exhaustive-deps
  const clear = () => { try { if (full) outbox.noteDraft(full, localStorage.getItem(full)); } catch { /* ignore */ } setV(empty); try { localStorage.removeItem(full); } catch { /* ignore */ } };
  return [v, set, clear];
}

/** The words under a card, in its own colour: accepted, sent and not yet accepted, or not taken. */
export const StateLine = ({ m }: { m: Mark }) => (m.line ? <div className={`state tone-${m.tone}`}>{m.line}</div> : null);

export function QueueCard({ q, send, can }: { q: NonNullable<Twm["decisions_waiting"]>[number]; send: Sender; can: boolean }) {
  const { at, mark } = useSent();
  const [text, setText, clearText] = useDraft(`q:${q.id}`, "");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const key = sentKey("q", q.id);
  const m = stateMark(key, !!q.answer, at(key));
  const go = async (p: Payload) => {
    setBusy(true); setErr("");
    const m = await send(p);
    setBusy(false);
    if (m) setErr(m); else { mark(key); clearText(); }
  };
  return (
    <div className="card">
      <div className="t">{q.id} · due {q.due}{q.class === "waits" ? " · waits for you" : ""}</div>
      <div className="meta">{q.q}</div>
      {q.body?.length ? <div className="meta">{q.body.map((b, i) => <div key={i}>{b}</div>)}</div> : null}
      {q.meaning && !q.answer ? <div className="meta"><i>{q.meaning}</i></div> : null}
      <StateLine m={m} />
      {q.answer ? <div className="meta"><b>Your answer:</b> {q.answer}</div>
        : m.tone === "sent" ? null
        : can ? (
          <>
            {q.default && <div className="meta">Default: {q.default}</div>}
            <input className="ans" value={text} onChange={(e) => setText(e.target.value)} placeholder="Type an answer" maxLength={2000} />
            <div className="row">
              {q.default && <button disabled={busy || !!text.trim()} onClick={() => void go(queueAcceptDefault(q.id))}>Accept default</button>}
              <button className="primary" disabled={busy || !text.trim()} onClick={() => void go(queueAnswer(q.id, text))}>Send answer</button>
            </div>
          </>
        ) : <div className="meta">Connect Dropbox in Settings to answer.</div>}
      {err && <div className="err">{err}</div>}
    </div>
  );
}
