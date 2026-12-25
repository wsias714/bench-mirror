import { useState } from "react";
import type { ReactNode } from "react";
import { rowDone, rowLater, sentKey } from "./lib/inbox.ts";
import { laterDays } from "./lib/later.ts";
import { useSent } from "./Answer.tsx";
import type { Sender } from "./Answer.tsx";

/** One mark per task: a Needs card and the Today or Week row about the same thing leave together. */
export const taskKey = (x: { id: string; row?: string }) => sentKey("d", "row", x.row ?? x.id);

/** Done and Later for one task row. Bench says what each row offers; `children` are the row's other buttons, on the same line. */
export default function RowActions({ x, send, children }: { x: { id: string; row?: string; done?: boolean; later_max?: string }; send: Sender; children?: ReactNode }) {
  const { mark } = useSent();
  const [open, setOpen] = useState(false);
  const [err, setErr] = useState("");
  const [date, setDate] = useState("");               // sent by the button, not by the picker: iOS fills a day in as it opens
  const pick = laterDays(x.later_max);
  const go = async (p: Parameters<Sender>[0]) => { const m = await send(p); if (m) setErr(m); else mark(taskKey(x)); };
  return (
    <>
      <div className="acts">
        {x.done ? <button className="primary" onClick={() => void go(rowDone(x.id))}>Done</button> : null}
        {children}
        {pick ? <button className="quiet" aria-expanded={open} onClick={() => setOpen(!open)}>Later</button> : null}
      </div>
      {open && pick ? (
        <div className="acts">
          {pick.days.map((d) => <button key={d.until} onClick={() => void go(rowLater(x.id, d.until))}>{d.label}</button>)}
          {pick.max > pick.min ? (
            <>
              <label className="pickday">{date ? `${Number(date.slice(5, 7))}/${Number(date.slice(8))}` : "Pick a date"}
                <input type="date" aria-label="Hide until" min={pick.min} max={pick.max} value={date} onChange={(e) => setDate(e.target.value)} />
              </label>
              {date >= pick.min && date <= pick.max ? <button className="primary" onClick={() => void go(rowLater(x.id, date))}>Hide until then</button> : null}
            </>) : null}
        </div>
      ) : null}
      {err && <div className="err">{err}</div>}
    </>
  );
}
