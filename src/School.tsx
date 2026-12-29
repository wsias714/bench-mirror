/* The School tab: four views (Now, Calendar, Periods, Documents) over the year Bench publishes. It always opens on
   Now. Read-only apart from the two taps Bench already takes (matching a worksheet, Submit LP). */
import { lazy, Suspense, useState } from "react";
import type { Homeschool, SchoolDoc } from "./lib/snapshot.ts";
import { todayIso } from "./lib/school.ts";
import { freshOnFail } from "./lib/fresh.ts";
import SchoolNow from "./SchoolNow.tsx";
import SchoolCalendar from "./SchoolCalendar.tsx";
import SchoolPeriods from "./SchoolPeriods.tsx";
import SchoolDocs from "./SchoolDocs.tsx";
import MapWorksheets from "./MapWorksheets.tsx";
import SubmitLpCard from "./SubmitLp.tsx";
import type { Sender } from "./Answer.tsx";

const PdfReader = lazy(() => freshOnFail(() => import("./PdfReader.tsx")));   // pdf.js loads only when a document is opened
const VIEWS = [["now", "Now"], ["calendar", "Calendar"], ["periods", "Periods"], ["documents", "Documents"]] as const;
type View = (typeof VIEWS)[number][0];

export default function SchoolView({ h, send, can, now }: { h?: Homeschool; send: Sender; can: boolean; now: number }) {
  const today = todayIso(now);
  const [view, setView] = useState<View>("now");
  const [day, setDay] = useState(today);
  const [jump, setJump] = useState("");
  const [doc, setDoc] = useState<SchoolDoc | null>(null);
  if (!h) return <div className="empty">School arrives with the next Bench update (within 15 minutes).</div>;
  if (!h.available) return <div className="empty">Homeschool data isn't available right now.</div>;
  const y = h.school;
  // Bench could not build the year this time: the two things that can be done still work.
  if (!y) return <>
    <div className="empty">The school year view isn't ready. It returns with the next Bench update.</div>
    {h.attach?.items.length ? <MapWorksheets a={h.attach} send={send} can={can} /> : null}
    {h.submit && <SubmitLpCard s={h.submit} send={send} can={can} />}
  </>;
  const show = (v: View) => { setView(v); window.scrollTo(0, 0); };
  const go = {
    calendar: (d: string) => { setDay(d); show("calendar"); },
    periods: (lp?: string) => { setJump(lp ?? ""); show("periods"); },
    documents: () => show("documents"),
  };

  return (
    <div className="sc">
      <div className="sc-views" role="group" aria-label="School views">
        {VIEWS.map(([k, label]) => <button key={k} type="button" className={view === k ? "on" : ""} aria-pressed={view === k} onClick={() => { setJump(""); show(k); }}>{label}</button>)}
      </div>
      {view === "now" && <SchoolNow h={h} y={y} today={today} read={setDoc} go={go} send={send} can={can} />}
      {view === "calendar" && <SchoolCalendar y={y} today={today} day={day} onDay={setDay} read={setDoc} />}
      {view === "periods" && <SchoolPeriods h={h} y={y} today={today} read={setDoc} jump={jump} send={send} can={can} />}
      {view === "documents" && <SchoolDocs h={h} y={y} read={setDoc} />}
      {doc && (
        <Suspense fallback={<div className="reader"><div className="empty">Loading…</div></div>}>
          <PdfReader id={doc.id} dir="school" title={doc.title} onClose={() => setDoc(null)}>
            {doc.url ? <a className="btn wide" href={doc.url} target="_blank" rel="noreferrer">Open in Drive ↗</a> : null}
          </PdfReader>
        </Suspense>)}
    </div>
  );
}
