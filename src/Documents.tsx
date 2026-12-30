import { lazy, Suspense, useState } from "react";
import { deskDone, sentKey } from "./lib/inbox.ts";
import { dayLabel, twmDocs } from "./lib/snapshot.ts";
import type { Twm, TwmDoc } from "./lib/snapshot.ts";
import { useSent } from "./Answer.tsx";
import { freshOnFail } from "./lib/fresh.ts";
import Comment, { FEEDBACK_FILES } from "./Comment.tsx";
import type { Sender } from "./Answer.tsx";
import { OrderButton } from "./Orders.tsx";

const PdfReader = lazy(() => freshOnFail(() => import("./PdfReader.tsx")));   // pdf.js loads only when a document is opened
const FIRST = 5;

const isDesign = (d: TwmDoc) => d.group === "Designs";
export const designDocs = (t: Twm) => twmDocs(t).filter(isDesign).sort((a, b) => a.title.localeCompare(b.title));

/** TWM's page mock-ups, one line each, in their own order; a tap opens one. */
export function Designs({ t, can }: { t: Twm; can: boolean }) {
  const [open, setOpen] = useState<TwmDoc | null>(null);
  return (
    <>
      <div className="folds">
        {designDocs(t).map((d) => (
          <button className="doc" key={d.id} onClick={() => setOpen(d)}><span className="doc-t">{d.title}</span></button>))}
      </div>
      {open && (
        <Suspense fallback={<div className="reader"><div className="empty">Loading…</div></div>}>
          <PdfReader id={open.id} title={open.title} onClose={() => setOpen(null)}>
            {can ? <Comment key={open.id} file={FEEDBACK_FILES.delivery} where="On your desk" item={`Page design ${open.title}`} /> : null}
          </PdfReader>
        </Suspense>)}
    </>
  );
}

/** Every TWM PDF, newest first, one line each. A dot marks one TWM is waiting for him to read; Done clears the dot and
    the document stays. */
export default function Documents({ t, send, can }: { t: Twm; send: Sender; can: boolean }) {
  const { waiting, mark } = useSent();
  const [open, setOpen] = useState<TwmDoc | null>(null);
  const [all, setAll] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const all_docs = twmDocs(t).filter((d) => !isDesign(d));
  const designs = designDocs(t).length;
  const ask = (d: TwmDoc) => (t.actions?.items ?? []).find((a) => a.kind === "pdf" && a.id === d.id && !waiting(sentKey("p", `act:${a.id}`)));
  const docs = [...all_docs.filter((d) => ask(d)), ...all_docs.filter((d) => !ask(d))];   // the ones to read come first, newest first
  const held = t.documents?.held ?? [];
  if (!docs.length && !held.length && !designs) return null;
  const a = open ? ask(open) : undefined;
  const done = async () => {
    if (!a) return;
    setBusy(true); setErr("");
    const m = await send(deskDone(a.title));
    setBusy(false);
    if (m) setErr(m); else { mark(sentKey("p", `act:${a.id}`)); window.history.back(); }
  };
  const unread = docs.filter((d) => ask(d)).length;
  return (
    <>
      {designs ? <><h2>Page designs ({designs})</h2><Designs t={t} can={can} /></> : null}
      <h2>Documents ({docs.length}{unread ? `, ${unread} to read` : ""})</h2>
      <div className="folds">
        {(all ? docs : docs.slice(0, Math.max(FIRST, unread))).map((d) => (
          <div className="doc-line" key={d.id}><button className="doc" onClick={() => { setErr(""); setOpen(d); }}>
            <span className={`doc-dot${ask(d) ? " on" : ""}`} aria-label={ask(d) ? "to read" : undefined} />
            <span className="doc-t">{d.title}</span>
            <span className="fold-r">{[d.group, dayLabel(d.date)].filter(Boolean).join(" · ")}</span>
          </button><OrderButton kind="doc" id={d.id} title={d.title} detail={d.group} /></div>))}
        {docs.length > Math.max(FIRST, unread) ? <button className="doc doc-more" onClick={() => setAll(!all)}>{all ? "Show fewer" : `All ${docs.length} documents`}</button> : null}
      </div>
      {held.length ? <div className="meta">Desktop only: {held.map((x) => `${x.title} (${x.why})`).join(", ")}</div> : null}
      {open && (
        <Suspense fallback={<div className="reader"><div className="empty">Loading…</div></div>}>
          <PdfReader id={open.id} title={open.title} onClose={() => setOpen(null)}>
            {err && <div className="err">{err}</div>}
            {a && can ? <button className="primary wide" disabled={busy} onClick={() => void done()}>Done reading</button> : null}
            <Comment key={open.id} file={FEEDBACK_FILES.delivery} where="On your desk" item={a?.title ?? `${open.title} (PDF)`} />
          </PdfReader>
        </Suspense>)}
    </>
  );
}
