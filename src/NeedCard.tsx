import { useState } from "react";
import { itemNote, needAct, sentKey } from "./lib/inbox.ts";
import { cardFace, phoneLink } from "./lib/snapshot.ts";
import type { NeedCard, NeedDo } from "./lib/snapshot.ts";
import { StateLine, useDraft, useSent } from "./Answer.tsx";
import type { Sender } from "./Answer.tsx";
import RowActions, { taskKey } from "./RowActions.tsx";
import { ageMark, stateMark } from "./lib/status.ts";
import { AskSend, AskThread, SourcePanel, useAskOn } from "./Ask.tsx";
import { OrderButton } from "./Orders.tsx";

const SENT = "Sent. Bench applies it within 15 minutes.";   // HiddenKinds

/** One thing that waits on Wade, the same shape on every surface (Bench src/needs.py, 2026-12-24): area and status; title;
    what the choice does or asks; what follows. "Details" opens the facts, the source text and the links. The buttons and
    the comment box are the whole interface: no line ever says how to approve or whom to tell. */
export default function NeedCardRow({ c, now, send, can, go, noOrder }: { c: NeedCard; now: number; send: Sender; can: boolean; go?: (t: "twm" | "school") => void; noOrder?: boolean }) {
  const f = cardFace(c, now);
  const acts = c.actions ?? [];
  const typed = acts.some((a) => a.do === "answer");     // a TWM interview card: the box is the answer
  const [note, setNote, clear] = useDraft(`act:${c.id}`, "");
  const [open, setOpen] = useState(false);
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const { waiting, at, mark } = useSent();
  const askOn = useAskOn(), twm = c.kind.startsWith("twm_");
  const [src, setSrc] = useState(false);
  const actKey = sentKey("d", "act", c.id), noteKey = sentKey("d", "note", c.id), muteKey = sentKey("d", "mute", c.id);
  const post = async (p: Parameters<Sender>[0], key: string, keep = false) => {
    setBusy(true); setErr("");
    const m = await send(p);
    setBusy(false);
    if (m) setErr(m); else { mark(key); if (p.kind === "need_act" && p.action === "approve" && c.row) mark(taskKey(c)); if (!keep) { clear(); setOpen(false); } }
  };
  // Typed words are the answer: while there are any, Accept lean is off, so it can't go out in their place.
  const words = typed && !!note.trim();
  const act = (action: NeedDo) => void post(needAct(c.id, action, note, c.fp ?? ""), actKey);
  const links = (c.links ?? []).filter((l) => phoneLink(l.url));
  const top = acts.length < 2 ? links.slice(0, 1) : [];    // the thing to open sits beside the button when there is room
  const rest = links.filter((l) => !top.includes(l));
  const done = [actKey, muteKey, taskKey(c)].some((k) => waiting(k) && !(c.last_try && Date.parse(c.last_try.at) + 60000 > at(k)));
  // Addressed (sent, or refused) is coloured; so is late. Everything else keeps the card's usual amber.
  const answered = [actKey, muteKey, taskKey(c)].find(waiting) ?? actKey;
  const m = done ? stateMark(answered, false, at(answered))
    : c.last_try ? { tone: "bad" as const, tag: "Not taken", line: "" } : stateMark(actKey, false, at(actKey), ageMark(c.due, c.since, now));
  const more = !!(f.facts.length || c.doc || rest.length || f.text || c.withheld || c.mute);
  return (
    <div className={`card need${c.private ? " private" : ""}${m.tone ? ` tone-${m.tone}` : ""}`}>
      <div className="need-area"><b>{f.area}</b>{m.tag ? <span className="tag">{m.tag}</span> : <span>{f.status}</span>}</div>
      <div className="t">{c.title}</div>
      {twm && !noOrder ? <OrderButton kind="need" id={c.id} title={c.title} detail={c.does ?? c.context} /> : null}
      {c.steps?.length && !f.does ? <ol className="need-steps">{c.steps.map((s, i) => <li key={i}>{s}</li>)}</ol> : f.does ? <div className="need-does">{f.does}</div> : null}
      {c.then ? <div className="need-then"><b>Then:</b> {c.then}</div> : null}
      {c.decided && <div className="meta warn">You chose “{c.decided.label}” on {c.decided.at}; it is still listed.</div>}
      {c.last_try && <div className="err">“{c.last_try.label}” did not go through ({c.last_try.at}): {c.last_try.message}</div>}
      {done || m.tone === "bad" ? <StateLine m={m} /> : null}
      {done ? null : (
        <>
          {typed && can ? <textarea className="ans" rows={3} maxLength={1000} value={note} onChange={(ev) => setNote(ev.target.value)} aria-label="Your answer"
            placeholder="Your answer" /> : null}
          <RowActions x={{ id: c.id, row: c.row, later_max: can ? c.later_max : undefined }} send={send}>
            {can ? acts.map((a) => (
              <button key={a.do} className={a.do === (words ? "answer" : "approve") ? "primary" : ""} disabled={busy || (a.do === "answer" ? !words : words)} onClick={() => act(a.do)}>{a.label}</button>
            )) : null}
            {c.kind === "twm_summary" && go ? <button className="primary" onClick={() => go("twm")}>Open TWM</button> : null}
            {c.kind === "lp_review" && go ? <button className="primary" onClick={() => go("school")}>Open School</button> : null}
            {top.map((l) => <a key={l.url} className="btn" href={l.url} target="_blank" rel="noopener noreferrer">{l.label}</a>)}
            {can && typed && askOn ? <AskSend id={c.id} text={note} send={send} bare label="Ask about this" onSent={clear} /> : null}
            {can && !typed && !open ? <button className="quiet" disabled={busy} onClick={() => setOpen(true)}>{askOn ? "Ask" : "Comment"}</button> : null}
            {can && askOn ? <button className="quiet" aria-expanded={src} onClick={() => setSrc(!src)}>{src ? "Hide source" : "Source"}</button> : null}
            {more ? <button className="quiet last" aria-expanded={show} onClick={() => setShow(!show)}>Details</button> : null}
          </RowActions>
          {open ? (
            <>
              <textarea className="ans" rows={3} maxLength={1000} value={note} onChange={(ev) => setNote(ev.target.value)} aria-label={askOn ? "Ask" : "Comment"} placeholder={askOn ? "Ask, or say what to do" : "Anything to add, fix or start"} autoFocus />
              <div className="row">
                {askOn ? <AskSend id={c.id} text={note} send={send} bare={twm} onSent={() => { clear(); setOpen(false); }} />
                  : <button className="primary" disabled={busy || !note.trim()} onClick={() => void post(itemNote(c.id, note), noteKey)}>Send comment</button>}
                <button disabled={busy} onClick={() => setOpen(false)}>Close</button>
              </div>
            </>
          ) : null}
        </>
      )}
      {waiting(noteKey) ? <div className="meta">Comment sent. Bench files it within 15 minutes.</div> : null}
      {err && <div className="err">{err}</div>}
      <AskThread id={c.id} send={send} />
      {src ? <SourcePanel id={c.id} /> : null}
      {(c.note_list ?? []).map((n, i) => (
        <div className="fb-note answered" key={i}><span className="eyebrow">{n.at} · {n.by}</span> {n.text}{n.status ? <div className="need-status">{n.status}</div> : null}</div>))}
      {more && show ? (
        <div className="need-details">
          {f.facts.map(([k, v], i) => <div className="need-fact" key={i}><b>{k}</b>{v}</div>)}
          {f.text ? <div className="need-fact">{f.text}</div> : null}
          {c.doc ? <div className="need-fact"><b>{c.doc.title}</b><div className="need-doc">{c.doc.text}</div></div> : null}
          {c.withheld ? <div className="meta">Part of this is on the desktop only.</div> : null}
          {rest.length ? <div className="row">{rest.map((l) => <a key={l.url} className="btn" href={l.url} target="_blank" rel="noopener noreferrer">{l.label}</a>)}</div> : null}
          {c.mute && can && !done ? <div className="row"><button disabled={busy} onClick={() => void post(needAct(c.id, "mute", "", c.fp ?? ""), muteKey, true)}>Don't show these: {c.mute}</button></div> : null}
        </div>
      ) : null}
    </div>
  );
}

/** The kinds he switched off, each with "Show again". */
export function HiddenKinds({ list, send, can }: { list: { id: string; label: string; count: number }[]; send: Sender; can: boolean }) {
  const { waiting, mark } = useSent();
  const [err, setErr] = useState("");
  const show = async (id: string) => { const m = await send(needAct(id, "unmute")); if (m) setErr(m); else { setErr(""); mark(sentKey("d", "unmute", id)); } };
  return (
    <details className="need-upkeep">
      <summary className="meta"><b>Hidden ({list.length})</b></summary>
      {list.map((m) => (
        <div className="need-hidden" key={m.id}>
          <span>{m.label}{m.count ? ` (${m.count} now)` : ""}</span>
          {waiting(sentKey("d", "unmute", m.id)) ? <span className="meta">{SENT}</span> : can ? <button onClick={() => void show(m.id)}>Show again</button> : null}
        </div>
      ))}
      {err && <div className="err">{err}</div>}
    </details>
  );
}
