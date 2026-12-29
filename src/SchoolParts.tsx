/* Small pieces every School screen shares: a document link, the checklist grid, the year strip, event and activity rows. */
import { useState } from "react";
import type { ReactNode } from "react";
import type { SchoolDoc, SchoolEvent, SchoolItem, SchoolPeriod, SchoolYear } from "./lib/snapshot.ts";
import { dayShort, docById, eventText, grid, list, lpName, medDay, meetingLink, meetingWindow, range, shortDay, daysBetween } from "./lib/school.ts";
import type { Cell } from "./lib/school.ts";
import { short } from "./SchoolReport.tsx";

export type Read = (d: SchoolDoc) => void;

/** Opens in the app when the file is on the phone, else in Drive, else is just text. */
export function DocLink({ doc, read, className, label, children }: { doc?: SchoolDoc; read: Read; className: string; label?: string; children: ReactNode }) {
  if (doc?.here) return <button type="button" className={className} aria-label={label} onClick={() => read(doc)}>{children}</button>;
  if (doc?.url) return <a className={`${className} out`} aria-label={label} href={doc.url} target="_blank" rel="noreferrer">{children}</a>;
  return <div className={`${className} none`}>{children}</div>;
}

const CELL_TEXT = { todo: "To do", missing: "Missing", overdue: "Overdue", made: "Made for you", none: "–" } as const;

/** The checklist: things owed down the side, one column per child. */
export function ChecklistGrid({ y, p, today, read }: { y: SchoolYear; p: SchoolPeriod; today: string; read: Read }) {
  const g = grid(p, today);
  const [why, setWhy] = useState<{ text: string; url?: string; open?: string; doc?: string } | null>(null);
  const howTo = (kid: string, subject: string) => setWhy({
    text: `${kid} ${subject}: add a photo or PDF of the sheet to ${kid}’s worksheet folder in Drive, under ${lpName(p)}, ${subject}, with the date in the file name.`,
    url: y.worksheets?.find((w) => w.child === kid)?.url, open: `${kid}’s folder ↗`,
  });
  const box = (c: Cell, kid: string, subject: string) => {
    const what = `${kid} ${subject}`;
    if (c.kind === "in") return <DocLink doc={docById(y, c.doc)} read={read} className="sc-cell in" label={`${what}, ${shortDay(c.date)}`}>✓ {shortDay(c.date)}</DocLink>;
    if (c.kind === "fix") return <button type="button" className="sc-cell missing" onClick={() => setWhy({ text: `${what}: ${c.why}`, doc: c.doc })}>{/name/i.test(c.why) ? "Fix name" : "Fix date"}</button>;
    if (c.kind === "todo" || c.kind === "missing" || c.kind === "overdue") return <button type="button" className={`sc-cell ${c.kind}`} aria-label={`${what}: ${CELL_TEXT[c.kind]}. How to add it`} onClick={() => howTo(kid, subject)}>{CELL_TEXT[c.kind]}</button>;
    return <div className={`sc-cell ${c.kind}`}>{CELL_TEXT[c.kind]}</div>;
  };
  return (
    <>
      <div className="sc-grid" style={{ gridTemplateColumns: `minmax(92px, 1fr) repeat(${g.kids.length}, minmax(0, 1fr))` }}>
        <span />{g.kids.map((k) => <b key={k} className="sc-kid">{k}</b>)}
        {g.rows.map((r) => [
          <span key={r.label} className="sc-what">{r.label}</span>,
          ...r.cells.map((c, i) => <div key={`${r.label}-${g.kids[i]}`} className="sc-slot">{box(c, g.kids[i], r.label)}</div>),
        ])}
      </div>
      {why && <div className="sc-why" role="status">
        <div>{why.text}</div>
        {why.url && <a className="btn" href={why.url} target="_blank" rel="noreferrer">{why.open}</a>}
        {why.doc && <DocLink doc={docById(y, why.doc)} read={read} className="btn">Open the sheet</DocLink>}
      </div>}
    </>
  );
}

const STRIP: Record<string, string> = { sent: "sent", now: "cur", next: "cur", open: "open", later: "" };
/** LP 1 to 8: green sent, navy now or next, amber ended and not sent, grey later. */
export function YearStrip({ y, onPick }: { y: SchoolYear; onPick?: (id: string) => void }) {
  return (
    <div className="sc-strip">
      {y.periods.map((p) => {
        const inner = <><i /><span>{lpName(p)}</span></>;
        const word = p.state === "sent" ? "sent" : p.state === "open" ? "not sent" : p.state === "later" ? "later" : "current";
        return onPick ? <button key={p.id} type="button" className={STRIP[p.state]} aria-label={`${lpName(p)}, ${word}`} onClick={() => onPick(p.id)}>{inner}</button>
          : <div key={p.id} className={STRIP[p.state]} title={word}>{inner}</div>;
      })}
    </div>
  );
}

export function MeetingCard({ y, p, today, children }: { y: SchoolYear; p: SchoolPeriod; today: string; children?: ReactNode }) {
  const w = meetingWindow(y, p, today), urgent = daysBetween(today, p.due) <= 7;
  return (
    <div className={`card sc-edge ${urgent ? "bad" : "warn"}`}>
      <div className="sc-head"><span className="t">Book the {lpName(p)} teacher meeting</span><span className={`sc-pill ${urgent ? "bad" : "warn"}`}>Not booked</span></div>
      <p className="sc-p">Agree a day with the teacher, from {medDay(w.from)} to {medDay(w.to)}, then add it here. The work samples are due at that meeting.</p>
      {w.trip && <div className="meta warn">{eventText(w.trip, y).title} ({range(w.trip.date, w.trip.end || w.trip.date)}) is in that stretch.</div>}
      <div className="row">
        <a className="btn primary" href={meetingLink(p, w.day)} target="_blank" rel="noreferrer">Add to calendar ↗</a>
        {children}
      </div>
    </div>
  );
}

const TONE: Record<SchoolEvent["kind"], string> = { period: "navy", due: "due", meeting: "due", off: "off", note: "due", trip: "trip", class: "class" };
/** One dated line: the day on the left, what it is on the right. */
export function EventRows({ y, events, onDay }: { y: SchoolYear; events: SchoolEvent[]; onDay?: (d: string) => void }) {
  return (
    <div className="folds">
      {events.map((e, i) => {
        const t = eventText(e, y);
        const body = <>
          <span className={`sc-bar ${TONE[e.kind]}`} />
          <span className="sc-date">{e.end ? <b className="sm">{shortDay(e.date)}<br />to {shortDay(e.end)}</b> : <><small>{dayShort(e.date)}</small><b>{shortDay(e.date)}</b></>}</span>
          <span className="sc-what2"><span>{t.title}</span>{t.sub ? <span className="meta">{t.sub}</span> : null}</span>
        </>;
        return onDay ? <button key={`${e.date}-${i}`} type="button" className="sc-ev" onClick={() => onDay(e.date)}>{body}</button>
          : <div key={`${e.date}-${i}`} className="sc-ev">{body}</div>;
      })}
    </div>
  );
}

/** Logged activities; a tap opens the details in place. */
export function ActivityRows({ rows, dated = true }: { rows: (SchoolItem & { date: string })[]; dated?: boolean }) {
  return (
    <div className="folds">
      {rows.map((a, i) => (
        <details className="sc-act" key={`${a.date}-${i}`}>
          <summary>
            <span className="sc-what2"><span className="sc-title">{a.title || "Activity"}</span>
              <span className="meta">{[dated ? medDay(a.date) : "", a.subjects.map(short).join(", "), a.minutes ? `${a.minutes} min` : ""].filter(Boolean).join(" · ")}</span></span>
            {a.state === "check" ? <span className="sc-pill warn">To confirm</span> : a.state === "booked" ? <span className="sc-pill">Booked</span>
              : a.sample ? <span className="sc-pill ok">{a.who ? `${a.who}’s sample` : "Sample"}</span> : null}
          </summary>
          <div className="sc-act-b">
            <div>{a.title}</div>
            <div className="meta">{[medDay(a.date), a.who || "Both", list(a.subjects) || "No subject", a.minutes ? `${a.minutes} minutes` : ""].filter(Boolean).join(" · ")}</div>
          </div>
        </details>))}
    </div>
  );
}
