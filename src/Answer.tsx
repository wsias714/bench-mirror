import { useEffect, useState } from "react";
import { deskAnswers, isWaiting, pruneSent, queueAcceptDefault, queueAnswer, sentKey } from "./lib/inbox.ts";
import type { Payload, Sent } from "./lib/inbox.ts";
import { outbox } from "./lib/sendAnswer.ts";
import type { Desk, Twm } from "./lib/snapshot.ts";
import { deskDue, isPending, stateMark } from "./lib/status.ts";
import type { Mark } from "./lib/status.ts";
import Fold from "./Fold.tsx";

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

/** The open CEO desk set (check-in or long form): one card per question, its reasons one tap away, one Submit. */
export function DeskCard({ d, send, can }: { d: Desk; send: Sender; can: boolean }) {
  const { waiting, at, mark } = useSent();
  const sid = d.id ?? "";
  const [pick, setPick, clearPick] = useDraft<Record<string, string>>(`desk:${sid}:pick`, {});
  const [note, setNote, clearNote] = useDraft<Record<string, string>>(`desk:${sid}:note`, {});
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const qs = d.questions ?? [];
  const open = openDeskQuestions(d, waiting);
  const ready = Object.fromEntries(open.filter((q) => pick[q.id] || (note[q.id] ?? "").trim())
    .map((q) => [q.id, { choice: pick[q.id] ?? "", note: (note[q.id] ?? "").trim() }]));
  const [first] = useState(open[0]?.id);     // the first open question starts open; he opens the rest
  const submit = async () => {
    setBusy(true); setErr("");
    const m = await send(deskAnswers(sid, ready));
    setBusy(false);
    if (m) setErr(m); else { Object.keys(ready).forEach((id) => mark(sentKey("d", sid, id))); clearPick(); clearNote(); }
  };
  return (
    <>
      <div className="folds">{qs.map((q) => {
        const k = sentKey("d", sid, q.id);
        const m = stateMark(k, !!q.answer, at(k), ready[q.id] ? { tone: "soon", tag: "Tap Submit", line: "" } : deskDue(d.due));
        return (
        <Fold key={q.id} title={q.text} open={q.id === first} mark={m}>
          {q.section && <div className="eyebrow">{q.section}</div>}
          <StateLine m={m} />
          {q.answer ? <div className="meta"><b>Your answer:</b> {[q.answer.choice, q.answer.note].filter(Boolean).join(". ")}</div>
            : m.tone === "sent" ? null
            : can ? (
              <>
                <div className="opts">{q.options.map((o) => (
                  <button key={o} className={pick[q.id] === o ? "on" : ""} aria-pressed={pick[q.id] === o} onClick={() => setPick({ ...pick, [q.id]: pick[q.id] === o ? "" : o })}>{o}</button>))}</div>
                <input className="ans" value={note[q.id] ?? ""} onChange={(e) => setNote({ ...note, [q.id]: e.target.value })} aria-label="Your own answer or a note" placeholder="Your own answer or a note" maxLength={2000} />
              </>
            ) : null}
          {q.lean || q.why ? (
            <details className="need-details"><summary>TWM's lean and why</summary>
              {q.lean && <div className="need-fact"><b>Lean</b>{q.lean}</div>}
              {q.why && <div className="need-fact"><b>Why</b>{q.why}</div>}
            </details>) : null}
        </Fold>);
      })}</div>
      {open.length > 0 && can && <button className="primary wide" disabled={busy || !Object.keys(ready).length} onClick={() => void submit()}>Submit {Object.keys(ready).length || ""} answer{Object.keys(ready).length === 1 ? "" : "s"}</button>}
      {open.length > 0 && !can && <div className="meta">Connect Dropbox in Settings to answer.</div>}
      {err && <div className="err">{err}</div>}
      {open.length > 0 && <div className="meta">Unanswered questions run on their lean.</div>}
      {d.intro && <details className="need-details"><summary>What TWM wrote</summary><p className="meta">{d.intro}</p></details>}
    </>
  );
}

/** The desk set's questions still waiting for him: not answered in the snapshot, not just sent from this phone. */
export const openDeskQuestions = (d: Desk | undefined, waiting: (key: string) => boolean) =>
  (d?.available ? d.questions ?? [] : []).filter((q) => !q.answer && !waiting(sentKey("d", d?.id ?? "", q.id)));
