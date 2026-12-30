import { lazy, Suspense, useState } from "react";
import type { ReactNode } from "react";
import { deskAnswers, deskDone, queueAnswer, sentKey } from "./lib/inbox.ts";
import type { Payload } from "./lib/inbox.ts";
import { twmDocs } from "./lib/snapshot.ts";
import type { DeskAction, DeskQuestion, NeedCard, Twm, TwmDoc } from "./lib/snapshot.ts";
import { QueueCard, StateLine, useDraft, useSent } from "./Answer.tsx";
import type { Sender } from "./Answer.tsx";
import Comment, { FEEDBACK_FILES } from "./Comment.tsx";
import { Designs, designDocs } from "./Documents.tsx";
import NeedCardRow from "./NeedCard.tsx";
import { freshOnFail } from "./lib/fresh.ts";
import { deskDue, stateMark } from "./lib/status.ts";
import type { Mark } from "./lib/status.ts";
import { ageOf, hero, sections, shortDay } from "./lib/twm.ts";
import type { TwmItem } from "./lib/twm.ts";
import { OrderButton } from "./Orders.tsx";

const PdfReader = lazy(() => freshOnFail(() => import("./PdfReader.tsx")));
const SHOWN = 3;   // rows of one heading before "All n"

export const Head = ({ t, r }: { t: string; r?: string }) => <div className="sc-row-h"><h2>{t}</h2>{r ? <span className="meta">{r}</span> : null}</div>;

/** One line that opens in place: a colour bar, two words about its age, the question, and what happens if he says nothing. */
export function Row({ bar, age, title, meta, mark, order, children }: { bar?: string; age?: [string, string] | null; title: string; meta?: ReactNode; mark?: Mark; order?: { kind: string; id: string; detail?: string; who?: string }; children: ReactNode }) {
  return (
    <details className={mark?.tone ? `sc-act tw-row tone-${mark.tone}` : "sc-act tw-row"}>
      <summary>
        <span className={`sc-bar ${bar ?? ""}`} />
        {age ? <span className="sc-date"><small>{age[0]}</small><b>{age[1]}</b></span> : null}
        <span className="sc-what2"><span className="tw-t">{title}</span>{meta ? <span className="meta">{meta}</span> : null}</span>
        {mark?.tag ? <span className="tag">{mark.tag}</span> : null}
        {order ? <OrderButton title={title} {...order} /> : null}
      </summary>
      <div className="sc-act-b">{children}</div>
    </details>
  );
}

/** A heading's rows, the first few showing and the rest behind one tap. */
export function Folded({ rows, what }: { rows: ReactNode[]; what: string }) {
  const [all, setAll] = useState(false);
  const cut = !all && rows.length > SHOWN + 1;
  return <div className="folds">{cut ? rows.slice(0, SHOWN) : rows}{cut ? <button className="doc doc-more" onClick={() => setAll(true)}>All {rows.length} {what}</button> : null}</div>;
}

const Foot = ({ src, item }: { src: string; item: string }) => (
  <div className="tw-foot"><span>{src}</span><Comment file={FEEDBACK_FILES.delivery} where="On your desk" item={item} /></div>
);

/** One check-in question: what TWM chose, the other choices, a note, and one Send for this question alone. */
function DeskBody({ t, q, i, send, can }: { t: Twm; q: DeskQuestion; i: TwmItem; send: Sender; can: boolean }) {
  const { at, mark } = useSent();
  const d = t.desk!, sid = d.id ?? "", key = sentKey("d", sid, q.id);
  const [pick, setPick, clearPick] = useDraft<string>(`desk:${sid}:${q.id}:pick`, "");
  const [note, setNote, clearNote] = useDraft<string>(`desk:${sid}:${q.id}:note`, "");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const m = stateMark(key, !!q.answer, at(key));
  const go = async () => {
    setBusy(true); setErr("");
    const r = await send(deskAnswers(sid, { [q.id]: { choice: pick, note: note.trim() } }));
    setBusy(false);
    if (r) setErr(r); else { mark(key); clearPick(); clearNote(); }
  };
  return (
    <>
      {i.rest ? <p className="tw-rest">{i.rest}</p> : null}
      <StateLine m={m} />
      {q.answer ? <div className="need-fact"><b>Your answer</b>{[q.answer.choice, q.answer.note].filter(Boolean).join(". ")}</div> : null}
      {q.lean ? <div className={`tw-lean${i.pick ? " wait" : ""}`}>
        <b>{i.pick ? "TWM's lean, if you don't pick" : i.ran ? "TWM went ahead on its lean" : "TWM's lean, if you don't answer"}</b>
        <p>{q.lean}</p>
        {!q.answer && m.tone !== "sent" ? <span>{i.ran ? "A new answer replaces it from the next 11 PM run." : "The next 11 PM run uses your answer if you send one first."}</span> : null}
      </div> : null}
      {i.pick && designDocs(t).length ? <><div className="tw-ask">The designs</div><Designs t={t} can={can} /></> : null}
      {q.answer || m.tone === "sent" ? null : can ? (
        <>
          <div className="tw-ask">{i.pick ? "Your pick" : "Your answer"}</div>
          <div className="opts">{q.options.map((o) => <button key={o} className={pick === o ? "on" : ""} aria-pressed={pick === o} onClick={() => setPick(pick === o ? "" : o)}>{o}</button>)}</div>
          <input className="ans" value={note} onChange={(e) => setNote(e.target.value)} aria-label="Your own answer or a note" placeholder="Your own answer or a note" maxLength={2000} />
          <button className="primary wide" disabled={busy || (!pick && !note.trim())} onClick={() => void go()}>Send answer</button>
        </>
      ) : <div className="meta">Connect Dropbox in Settings to answer.</div>}
      {err && <div className="err">{err}</div>}
      {q.why ? <div className="need-fact tw-why"><b>Why it matters</b>{q.why}</div> : null}
      <Foot src={[`From ${d.title ?? "the check-in"}`, i.asked ? `asked ${shortDay(i.asked)}` : ""].filter(Boolean).join(", ")} item={`${d.title ?? "Check-in"}: ${i.head}`} />
    </>
  );
}

/** A task on the desk: where it stands, the thing to open, notes, and Done (or the choice it asks for). */
function TaskBody({ t, a, i, send, can }: { t: Twm; a: DeskAction; i: TwmItem; send: Sender; can: boolean }) {
  const { at, mark } = useSent();
  const key = sentKey("p", `act:${a.id}`), m = stateMark(key, false, at(key));
  const [text, setText, clearText] = useDraft(`act:${a.id}`, "");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [doc, setDoc] = useState<TwmDoc | null>(null);
  const report = /\breport\b/i.test(a.title) ? twmDocs(t).find((d) => d.group === "Your report") : undefined;
  const decision = a.kind === "decision" && !!a.qid, typed = decision || !!a.pick;
  const go = async (p: Payload) => {
    setBusy(true); setErr("");
    const r = await send(p);
    setBusy(false);
    if (r) setErr(r); else { clearText(); mark(key); }
  };
  return (
    <>
      {a.context && a.context !== a.title ? <p className="tw-rest">{a.context}</p> : null}
      <StateLine m={m} />
      {i.stands ? <div className="need-fact"><b>Where it stands</b>{i.stands}</div> : null}
      {i.was ? <div className="need-fact"><b>Moved</b>First due {i.was}.</div> : null}
      {a.pick && /\bdesigns\b/i.test(a.title) && designDocs(t).length ? <Designs t={t} can={can} /> : null}
      {report ? <button className="wide" onClick={() => setDoc(report)}>Open {report.title}</button> : null}
      {a.kind === "checkin" ? <div className="meta">This check-in isn't open for answers here yet.</div> : null}
      {m.tone === "sent" || a.kind === "checkin" ? null : !can ? <div className="meta">Connect Dropbox in Settings to respond.</div> : typed ? (
        <>
          <input className="ans" value={text} onChange={(e) => setText(e.target.value)} aria-label="Your answer" placeholder="Your answer" maxLength={1000} />
          <button className="primary wide" disabled={busy || !text.trim()} onClick={() => void go(decision ? queueAnswer(a.qid, text) : deskDone(a.title, text))}>Send answer</button>
        </>
      ) : <button className="primary wide" disabled={busy} onClick={() => void go(deskDone(a.title))}>Done</button>}
      {err && <div className="err">{err}</div>}
      <Foot src={report ? "Your notes go in Comment; TWM reads them at 11 PM." : "From your TWM desk"} item={a.title} />
      {doc ? (
        <Suspense fallback={<div className="reader"><div className="empty">Loading…</div></div>}>
          <PdfReader id={doc.id} title={doc.title} onClose={() => setDoc(null)}>
            <Comment file={FEEDBACK_FILES.delivery} where="On your desk" item={a.title} />
          </PdfReader>
        </Suspense>) : null}
    </>
  );
}

/** What waits on him, one row each, under the date it is due or who is assuming what. */
export default function ForYou({ t, items, needs, send, can, now }: { t: Twm; items: TwmItem[]; needs: NeedCard[]; send: Sender; can: boolean; now: number }) {
  const { waiting, at } = useSent();
  const keyOf = (i: TwmItem) => (i.t === "desk" ? sentKey("d", i.set ?? "", i.id) : i.t === "decision" ? sentKey("q", i.id)
    : i.t === "task" ? sentKey("p", `act:${i.id}`) : sentKey("d", "act", i.id));
  const todo = items.filter((i) => !waiting(keyOf(i)));
  const h = hero(todo, now);
  const answered = (t.desk?.available ? t.desk.questions ?? [] : []).filter((q) => q.answer);

  const row = (i: TwmItem) => {
    const k = keyOf(i);
    const m = stateMark(k, false, at(k), i.t === "desk" && !i.ran ? deskDue(t.desk?.due, now) : undefined);
    let body: ReactNode = null;
    if (i.t === "desk") {
      const q = t.desk?.questions?.find((x) => x.id === i.id);
      body = q ? <DeskBody t={t} q={q} i={i} send={send} can={can} /> : null;
    } else if (i.t === "task") {
      const a = t.actions?.items?.find((x) => x.id === i.id);
      body = a ? <TaskBody t={t} a={a} i={i} send={send} can={can} /> : null;
    } else if (i.t === "decision") {
      const q = t.decisions_waiting?.find((x) => x.id === i.id);
      body = q ? <><QueueCard q={q} send={send} can={can} /><Foot src={`Decision ${q.id}`} item={t.actions?.items?.find((a) => a.qid === q.id)?.title ?? q.q} /></> : null;
    } else {
      const c = needs.find((x) => x.id === i.id);
      body = c ? <>{i.rest ? <p className="tw-rest">{i.rest}</p> : null}<NeedCardRow c={c} now={now} send={send} can={can} noOrder /></> : null;
    }
    return (
      <Row key={`${i.t}:${i.id}`} bar={i.group === "due" ? "due" : i.group === "waits" ? "bad" : "navy"} age={ageOf(i, now)} title={i.head}
        meta={i.say ? <><b>{i.label}:</b> {i.say}</> : null} mark={m.tone ? m : undefined}
        order={{ kind: i.t, id: i.id, detail: [i.rest, i.say].filter(Boolean).join(" ") }}>{body}</Row>
    );
  };

  return (
    <>
      <section className={`card sc-edge ${h.tone}`}>
        <div className="sc-head"><span className="t">Waiting on you</span><span className={`sc-pill solid ${h.tone}`}>{h.pill}</span></div>
        <h2 className="sc-say">{h.say}</h2>
        {h.line ? <p className="sc-p dim">{h.line}</p> : null}
      </section>
      {sections(items, t.desk?.due, now).map((s) => (
        <div key={s.key}>
          <Head t={s.title} r={s.note} />
          <Folded rows={s.items.map(row)} what="questions" />
          {s.key === "checkin" && t.desk?.intro ? <details className="more"><summary>What TWM wrote with the check-in</summary><p className="meta">{t.desk.intro}</p></details> : null}
        </div>))}
      {t.decisions_council?.length ? <><Head t="From the council" /><div className="folds">{t.decisions_council.map((q, i) => <div className="fold-line" key={i}>{q}</div>)}</div></> : null}
      {answered.length ? <><Head t="Answered" r="TWM reads it at 11 PM" /><div className="folds">
        {answered.map((q) => <Row key={q.id} bar="" title={q.text} mark={stateMark("", true, 0)} order={{ kind: "answered", id: q.id, detail: [q.answer?.choice, q.answer?.note].filter(Boolean).join(". ") }}>
          <div className="need-fact"><b>Your answer</b>{[q.answer?.choice, q.answer?.note].filter(Boolean).join(". ")}</div></Row>)}
      </div></> : null}
      {t.actions?.hidden_private ? <div className="meta">{t.actions.hidden_private} more on the desktop</div> : null}
    </>
  );
}
