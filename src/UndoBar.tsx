import { useEffect, useState } from "react";
import { heldLabel } from "./lib/outbox.ts";
import { outbox } from "./lib/sendAnswer.ts";

/** What was just tapped, for the few seconds it can still be taken back; and anything that would not send. */
export default function UndoBar() {
  const [, redraw] = useState(0);
  useEffect(() => { const off = outbox.subscribe(() => redraw((n) => n + 1)); return () => { off(); }; }, []);
  const held = outbox.list();
  const stuck = held.filter((h) => h.err), last = held.filter((h) => !h.err && !h.sending).at(-1);
  if (last) {
    const n = held.length - stuck.length;
    return (
      <div className="undo" role="status">
        <span>{heldLabel(last.p)}{n > 1 ? ` (${n} going out)` : ""}</span>
        <button onClick={() => outbox.undo(last.p.id)}>Undo</button>
      </div>);
  }
  if (!stuck.length) return null;
  return (
    <div className="undo bad-undo" role="alert">
      <span>Not sent{stuck.length > 1 ? ` (${stuck.length})` : `: ${heldLabel(stuck[0].p)}`}. {stuck[0].err}</span>
      <button onClick={() => void outbox.retry()}>Try again</button>
      <button onClick={() => outbox.undo(stuck[0].p.id)}>Discard</button>
    </div>);
}
