import { useState } from "react";
import { deskDone, queueAnswer, sentKey } from "./lib/inbox.ts";
import type { Payload } from "./lib/inbox.ts";
import { dayLabel } from "./lib/snapshot.ts";
import type { DeskAction, Twm } from "./lib/snapshot.ts";
import { DeskCard, openDeskQuestions, useDraft, useSent } from "./Answer.tsx";
import Comment, { FEEDBACK_FILES } from "./Comment.tsx";
import Fold from "./Fold.tsx";
import { ageMark, stateMark } from "./lib/status.ts";
import { Designs, designDocs } from "./Documents.tsx";
import type { Sender } from "./Answer.tsx";

/** One thing on the desk that is not a document: a task gets Done, a choice is closed only with the choice typed. */
function Row({ a, t, send, can }: { a: DeskAction; t: Twm; send: Sender; can: boolean }) {
  const { mark } = useSent();
  const [text, setText, clearText] = useDraft(`act:${a.id}`, "");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const go = async (p: Payload) => {
    setBusy(true); setErr("");
    const m = await send(p);
    setBusy(false);
    if (m) setErr(m); else { clearText(); mark(sentKey("p", `act:${a.id}`)); }
  };
  const decision = a.kind === "decision" && !!a.qid;
  const typed = decision || !!a.pick;
  return (
    <div className="card">
      {a.context && a.context !== a.title && <div className="meta">{a.qid ? `${a.qid}: ` : ""}{a.context}</div>}
      {a.action && <div className="meta">{a.action}</div>}
      {a.status && <div className="meta">Status: {a.status}</div>}
      {/\bdesigns\b/i.test(a.title) && designDocs(t).length ? <Designs t={t} can={can} /> : null}
      {a.kind === "checkin" ? <div className="meta">This check-in isn't open for answers here yet.</div>
        : a.kind === "pdf" ? <div className="meta">This PDF isn't on the phone yet. Open it on the desktop.</div> : null}
      {a.info ? null : !can ? <div className="meta">Connect Dropbox in Settings to respond.</div>
        : a.kind === "checkin" ? null
        : typed ? (
          <>
            <input className="ans" value={text} onChange={(e) => setText(e.target.value)} aria-label="Your answer" placeholder="Your answer" maxLength={1000} />
            <div className="row"><button className="primary" disabled={busy || !text.trim()} onClick={() => void go(decision ? queueAnswer(a.qid, text) : deskDone(a.title, text))}>Answer</button></div>
          </>)
        : <div className="row"><button className="primary" disabled={busy} onClick={() => void go(deskDone(a.title))}>Done</button></div>}
      {err && <div className="err">{err}</div>}
      <Comment file={FEEDBACK_FILES.delivery} where="On your desk" item={a.title} />
    </div>
  );
}

/** What needs him first: the open check-in, then the other desk items one line each. Documents have their own list and
    queue decisions sit under Open questions. */
export default function OnYourDesk({ t, send, can }: { t: Twm; send: Sender; can: boolean }) {
  const { waiting, at } = useSent();
  const d = t.actions, desk = t.desk?.available ? t.desk : undefined;
  const open = openDeskQuestions(desk, waiting);
  const asked = new Set((t.decisions_waiting ?? []).map((q) => q.id));
  const rows = (d?.items ?? []).filter((a) => !waiting(sentKey("p", `act:${a.id}`))   // sent from here: it drops off at once
    && !(a.kind === "checkin" && desk?.id === a.set) && !(a.kind === "decision" && asked.has(a.qid)) && !(a.kind === "pdf" && a.pdf));
  const title = desk?.title ?? "Check-in";
  // With nothing left to answer the set is one line: green only when every answer in it has been accepted.
  const unaccepted = desk ? (desk.questions ?? []).filter((q) => !q.answer).map((q) => sentKey("d", desk.id ?? "", q.id)) : [];
  const setMark = unaccepted.length ? stateMark(unaccepted[0], false, at(unaccepted[0])) : stateMark("", true, 0);
  const set = desk && <><DeskCard d={desk} send={send} can={can} /><Comment file={FEEDBACK_FILES.delivery} where="On your desk" item={title} /></>;
  return (
    <>
      {open.length ? <><h2>{title}{desk?.due ? ` · due ${desk.due}` : ""}</h2>{set}</> : null}
      {rows.length || (desk && !open.length) ? (
        <>
          <h2>On your desk</h2>
          <div className="folds">
            {rows.map((a) => <Fold key={a.id} title={a.title} right={dayLabel(a.due) || a.due || (a.nudge && a.waiting_days ? `${a.waiting_days} days` : "")} mark={a.info ? undefined : ageMark(a.due, undefined)}><Row a={a} t={t} send={send} can={can} /></Fold>)}
            {desk && !open.length ? <Fold title={title} mark={setMark}>{set}</Fold> : null}
          </div>
        </>) : null}
      {!open.length && !rows.length ? <div className="empty">Nothing needs you.</div> : null}
      {d?.hidden_private ? <div className="meta">{d.hidden_private} more on the desktop</div> : null}
    </>
  );
}
