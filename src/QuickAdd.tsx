import { useState } from "react";
import { quickAdd, quickChange, quickUndo } from "./lib/inbox.ts";
import { AREAS, addedRows, isNews, placeLine } from "./lib/quickadd.ts";
import type { AddedRow, QuickPayload } from "./lib/quickadd.ts";
import { sendAnswer } from "./lib/sendAnswer.ts";
import { useDraft } from "./Answer.tsx";
import { addSent, useAdded } from "./Ask.tsx";

/* The ids this phone typed: only those show on Today while new. */
const MINE = "bm-mine";
const mine = (): Set<string> => { try { return new Set(JSON.parse(localStorage.getItem(MINE) || "[]") as string[]); } catch { return new Set(); } };
const post = async (p: QuickPayload) => {
  const m = await sendAnswer(p);
  if (!m) {
    addSent(p);
    if (!p.of) try { localStorage.setItem(MINE, JSON.stringify([...mine(), p.id].slice(-20))); } catch { /* it just sits by its date */ }
  }
  return m;
};

/** Area and day beside each other. Left alone on a new task, Bench reads them from the words. */
function Place({ area, due, fixed, set }: { area: string; due: string; fixed?: boolean; set: (area: string, due: string) => void }) {
  return (
    <div className="qa-place">
      <label className="field">Area
        <select value={area} onChange={(e) => set(e.target.value, due)}>
          {fixed ? null : <option value="">From the words</option>}
          {AREAS.map(([k, n]) => <option key={k} value={k}>{n}</option>)}
        </select>
      </label>
      <label className="field">Due
        <input type="date" value={due} onChange={(e) => set(area, e.target.value)} />
      </label>
    </div>
  );
}

/** One task Bench made from the "+" box: where it went, Undo, and Change. */
function Row({ r }: { r: AddedRow }) {
  const [edit, setEdit] = useState<{ text: string; area: string; due: string } | null>(null);
  const [err, setErr] = useState("");
  const go = async (p: QuickPayload) => { const m = await post(p); setErr(m); if (!m) setEdit(null); };
  return (
    <div className="card">
      <div className="t">{r.title || "Your new task"}</div>
      <div className={r.state === "refused" ? "err" : "meta"} role="status">{r.state === "refused" ? r.why : [r.busy && (r.why || r.busy), placeLine(r)].filter(Boolean).join(" · ")}</div>
      {edit ? (
        <>
          <input aria-label="Task" value={edit.text} maxLength={300} onChange={(e) => setEdit({ ...edit, text: e.target.value })} />
          <Place area={edit.area} due={edit.due} fixed set={(area, due) => setEdit({ ...edit, area, due })} />
        </>) : null}
      {r.state === "filed" && !r.busy ? (
        <div className="acts">
          {edit ? <button className="primary" disabled={!edit.due} onClick={() => void go(quickChange(r.id, edit.text, edit.area, edit.due))}>Save</button>
            : <button onClick={() => setEdit({ text: r.title, area: r.area, due: r.due })}>Change</button>}
          {edit ? <button onClick={() => setEdit(null)}>Cancel</button> : <button onClick={() => void go(quickUndo(r.id))}>Undo</button>}
        </div>) : null}
      {err && <div className="err">{err}</div>}
    </div>
  );
}

const useRows = () => { const { added, sent } = useAdded(); return addedRows(added, sent); };

/** On Today: what was just added. */
export function JustAdded() {
  const own = mine(), rows = useRows().filter((r) => isNews(r, own));
  return rows.length ? <section><h2>Just added</h2>{rows.map((r) => <Row key={r.id} r={r} />)}</section> : null;
}

export default function QuickAddSheet({ onClose }: { onClose: () => void }) {
  const [d, setD, clear] = useDraft("quick-add", { text: "", area: "", due: "" });
  const [err, setErr] = useState("");
  const rows = useRows();
  const go = async () => { const m = await post(quickAdd(d.text, d.area, d.due)); if (m) setErr(m); else { clear(); onClose(); } };
  return (
    <div className="scrim" onClick={onClose}>
      <div className="sheet" role="dialog" aria-label="Add a task" onClick={(e) => e.stopPropagation()}>
        <h2>Add a task</h2>
        <textarea className="ans" rows={2} maxLength={300} autoFocus aria-label="Task" placeholder="Call the plumber Friday" value={d.text} onChange={(e) => setD({ ...d, text: e.target.value })} />
        <Place area={d.area} due={d.due} set={(area, due) => setD({ ...d, area, due })} />
        <div className="row">
          <button onClick={onClose}>Close</button>
          <button className="primary" disabled={!d.text.trim()} onClick={() => void go()}>Add</button>
        </div>
        {err && <div className="err">{err}</div>}
        {rows.length ? <details className="need-details"><summary>Added in the last two days ({rows.length})</summary>{rows.map((r) => <Row key={r.id} r={r} />)}</details> : null}
      </div>
    </div>
  );
}
