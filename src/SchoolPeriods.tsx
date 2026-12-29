/* School's learning periods: what is owed now, what was sent (with the sheets), and what is still to come. */
import { useEffect, useState } from "react";
import type { Homeschool, SchoolPeriod, SchoolYear } from "./lib/snapshot.ts";
import { hours } from "./lib/homeschool.ts";
import { activities, clock, daysBetween, eventText, focusPeriod, lpName, medDay, openLine, openPeriods, owed, range, sampleCount, sentPeriods, shortDay, subjectShare, plural, list, working } from "./lib/school.ts";
import { ActivityRows, ChecklistGrid, MeetingCard, YearStrip } from "./SchoolParts.tsx";
import type { Read } from "./SchoolParts.tsx";
import { LpReportView, short } from "./SchoolReport.tsx";
import SubmitLpCard from "./SubmitLp.tsx";
import Fold from "./Fold.tsx";
import type { Sender } from "./Answer.tsx";

const anchor = (id: string) => `sc-${id}`;
const meetingLine = (p: SchoolPeriod) => (p.meeting ? `Teacher meeting ${medDay(p.meeting.date)}${p.meeting.time ? `, ${clock(p.meeting.time)}` : ""}.` : "");

function Done({ h, y, p, today, read, start }: { h: Homeschool; y: SchoolYear; p: SchoolPeriod; today: string; read: Read; start: boolean }) {
  const [open, setOpen] = useState(start);
  const [chart, setChart] = useState(false);
  const [log, setLog] = useState(false);
  useEffect(() => { if (start) setOpen(true); }, [start]);
  const share = subjectShare(p);
  const under = share.filter((s) => s.pct < 100);
  const same = (f: (k: SchoolPeriod["kids"][number]) => string) => {
    const v = p.kids.map(f);
    return new Set(v).size === 1 ? v[0] : v.join(" / ");
  };
  const rows = log ? activities(y, p.start, p.end) : [];
  const count = Math.max(0, ...p.kids.map((k) => k.entries));
  return (
    <div className="card sc-edge ok" id={anchor(p.id)}>
      <button type="button" className="sc-fold" aria-expanded={open} onClick={() => setOpen(!open)}>
        <span className="sc-what2"><span className="t">{lpName(p)}</span><span className="meta">{range(p.start, p.end)} · {list([...new Set(p.kids.flatMap((k) => k.samples.map((s) => s.subject)))])}</span></span>
        <span className="sc-pill solid ok">Submitted</span><span aria-hidden="true">{open ? "▴" : "▾"}</span>
      </button>
      {open && <>
        {p.meeting && <div className="meta">{meetingLine(p)}</div>}
        <ChecklistGrid y={y} p={p} today={today} read={read} />
        <p className="meta">Tap a green box to open the sheet or report.</p>
        {p.folder_url && <a className="btn wide" href={p.folder_url} target="_blank" rel="noreferrer">{lpName(p)} folder in Drive ↗</a>}
        <div className="grid3">
          <div><b>{same((k) => hours(k.minutes))}</b><span>{new Set(p.kids.map((k) => hours(k.minutes))).size === 1 ? "per child" : p.kids.map((k) => k.name).join(" / ")}</span></div>
          <div><b>{same((k) => String(k.entries))}</b><span>activities</span></div>
          <div><b>{same((k) => String(k.days))}</b><span>active days</span></div>
        </div>
        {share.length > 0 && <>
          <div className="t">{under.length ? `${plural(under.length, "subject")} under target` : "Every subject passed its target"}</div>
          <div className="sc-chips">{share.map((s) => <span key={s.subject} className={`sc-pill ${s.pct < 100 ? "warn" : "ok"}`}>{short(s.subject)} {s.pct}%</span>)}</div>
        </>}
        {h.lp_report?.lp.id === p.id && h.lp_report.students.length > 0 && <>
          <button type="button" className="sc-more" aria-expanded={chart} onClick={() => setChart(!chart)}>{chart ? "Hide the report" : "Report view and year chart"}</button>
          {chart && <LpReportView r={h.lp_report} />}
        </>}
        {count > 0 && <>
          <button type="button" className="sc-more" aria-expanded={log} onClick={() => setLog(!log)}>{log ? "Hide activities" : "All activities"}</button>
          {log && <ActivityRows rows={rows} />}
        </>}
      </>}
    </div>
  );
}

export default function SchoolPeriods({ h, y, today, read, jump, send, can }: { h: Homeschool; y: SchoolYear; today: string; read: Read; jump: string; send: Sender; can: boolean }) {
  const focus = focusPeriod(y, today);
  const inPeriod = !!working(y, today);
  const open = openPeriods(y, today);
  const done = sentPeriods(y).filter((p) => p.id !== focus?.id).reverse();
  const later = y.periods.filter((p) => p.state === "later" && p.id !== focus?.id);
  const sent = sentPeriods(y).length;
  const trip = (p: SchoolPeriod) => y.events.find((e) => e.kind === "trip" && e.date <= p.end && (e.end || e.date) >= p.start);
  const goTo = (id: string) => document.getElementById(anchor(id))?.scrollIntoView({ behavior: "smooth", block: "start" });
  useEffect(() => { if (jump) goTo(jump); }, [jump]);

  return (
    <>
      <div className="card">
        <div className="sc-head"><span className="t">{sent} of {y.periods.length} submitted</span>
          {focus ? <span className="meta">{inPeriod ? "Now" : "Next"}: {lpName(focus)}{inPeriod ? "" : `, ${shortDay(focus.start)}`}</span> : null}</div>
        <YearStrip y={y} onPick={goTo} />
      </div>

      {open.map((p) => (
        <div key={p.id}>
          <h2>Not sent</h2>
          <div className="card sc-edge warn" id={anchor(p.id)}>
            <div className="sc-head"><span className="t">{lpName(p)}</span><span className="sc-pill solid warn">Ended {shortDay(p.end)}</span></div>
            <p className="sc-p">{openLine(p)}</p>
            <ChecklistGrid y={y} p={p} today={today} read={read} />
          </div>
        </div>))}

      {focus && focus.state !== "sent" && (() => {
        const need = owed(focus), n = sampleCount(focus);
        const asked = [...new Set(focus.kids.flatMap((k) => [...k.samples.map((s) => s.subject), ...k.missing]))];
        const pill = !inPeriod ? `Starts in ${plural(daysBetween(today, focus.start), "day")}` : !need.length ? "Ready to send" : `${plural(need.length, "thing")} missing`;
        const submit = h.submit && h.submit.lp === focus.id ? h.submit : null;
        return <>
          <h2>{inPeriod ? "Now" : "Next"}</h2>
          <div className="card sc-edge navy" id={anchor(focus.id)}>
            <div className="sc-head"><span className="t">{lpName(focus)}</span><span className={`sc-pill solid ${!inPeriod ? "navy" : need.length ? "warn" : "ok"}`}>{pill}</span></div>
            <p className="sc-p">{range(focus.start, focus.end)}. {list(asked)} samples.</p>
            {focus.meeting ? <div className="meta">{meetingLine(focus)}</div>
              : <div className="meta warn">Teacher meeting not booked.</div>}
            {inPeriod && <ChecklistGrid y={y} p={focus} today={today} read={read} />}
            {!submit && <div className="meta">{n.have} of {n.need} samples in. “Submit {lpName(focus)}” shows here once the period starts.</div>}
            {focus.folder_url && <a className="btn wide" href={focus.folder_url} target="_blank" rel="noreferrer">{lpName(focus)} folder in Drive ↗</a>}
          </div>
          {inPeriod && !focus.meeting && <MeetingCard y={y} p={focus} today={today} />}
          {submit && (submit.ready ? <SubmitLpCard s={submit} send={send} can={can} />
            : <div className="folds"><Fold title={`Submit ${lpName(focus)}: pick the samples`} right={`${n.have} of ${n.need}`}><SubmitLpCard s={submit} send={send} can={can} /></Fold></div>)}
        </>;
      })()}
      {focus && focus.state === "sent" && <Done h={h} y={y} p={focus} today={today} read={read} start />}

      {done.length > 0 && <>
        <h2>Done</h2>
        {done.map((p, i) => <Done key={p.id} h={h} y={y} p={p} today={today} read={read} start={p.id === jump || (i === 0 && !inPeriod && !jump)} />)}
      </>}

      {later.length > 0 && <>
        <h2>Later</h2>
        <div className="folds">
          {later.map((p) => (
            <div className="sc-later" key={p.id} id={anchor(p.id)}>
              <b>{lpName(p)}</b>
              <span className="sc-what2"><span>{range(p.start, p.end)}</span>{trip(p) ? <span className="meta">{eventText(trip(p)!, y).title} falls inside</span> : null}</span>
              {trip(p) ? <span className="sc-pill warn">Plan ahead</span> : null}
            </div>))}
        </div>
      </>}
    </>
  );
}
