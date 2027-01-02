import { useState } from "react";
import type { ReactNode } from "react";
import RowActions from "./RowActions.tsx";
import { itemNote, sentKey } from "./lib/inbox.ts";
/** Anything with notes: a Today/Week row, or a Needs card. */
type Noted = { id: string; done?: boolean; later_max?: string; notes?: number; note_list?: { at: string; by: string; text: string; status?: string }[] };
import { useDraft, useSent } from "./Answer.tsx";
import type { Sender } from "./Answer.tsx";
import { AskSend, AskThread, SourcePanel, useAskOn } from "./Ask.tsx";

/** A row's Done and Later, and its progress notes: the newest few from the snapshot, plus a box that sends a new one. */
export default function CardNotes({ e, send, can }: { e: Noted; send: Sender; can: boolean }) {
  const [text, setText, clear] = useDraft(`note:${e.id}`, "");
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const askOn = useAskOn();
  const [src, setSrc] = useState(false);
  const { waiting, mark } = useSent();
  const key = sentKey("d", "note", e.id);
  const go = async () => {
    setBusy(true); setErr("");
    const m = await send(itemNote(e.id, text));
    setBusy(false);
    if (m) setErr(m); else { mark(key); clear(); setOpen(false); }
  };
  const add: ReactNode = can ? <>
    {!open && <button className="quiet" onClick={() => setOpen(true)}>{askOn ? "Ask" : e.notes ? `Notes (${e.notes})` : "Note"}</button>}
    {askOn && <button className="quiet" aria-expanded={src} onClick={() => setSrc(!src)}>{src ? "Hide source" : "Source"}</button>}
  </> : null;
  return (
    <div className="fb">
      {can ? <RowActions x={e} send={send}>{add}</RowActions> : null}
      {(e.note_list ?? []).map((n, i) => (
        <div className="fb-note answered" key={i}><span className="eyebrow">{n.at} · {n.by}</span> {n.text}{n.status ? <div className="need-status">{n.status}</div> : null}</div>))}
      {waiting(key) && <div className="meta">Note sent. Bench files it within 15 minutes.</div>}
      <AskThread id={e.id} send={send} />
      {src ? <SourcePanel id={e.id} /> : null}
      {open && (
        <>
          <textarea className="ans" rows={3} maxLength={1000} value={text} onChange={(ev) => setText(ev.target.value)} aria-label={askOn ? "Ask" : "Note"} placeholder={askOn ? "Ask, or note progress" : "Anything to add, fix or start"} autoFocus />
          <div className="row">
            <button disabled={busy} onClick={() => setOpen(false)}>Close</button>
            {askOn ? <AskSend id={e.id} text={text} send={send} onSent={() => { clear(); setOpen(false); }} />
              : <button className="primary" disabled={busy || !text.trim()} onClick={() => void go()}>Save note</button>}
          </div>
          {err && <div className="err">{err}</div>}
        </>)}
    </div>
  );
}
