/* School, the first screen: one plain sentence about where things stand, what to do about it, and what is next. */
import { useState } from "react";
import { agoLabel } from "./lib/snapshot.ts";
import type { Homeschool, SchoolYear } from "./lib/snapshot.ts";
import { pace, syncState } from "./lib/homeschool.ts";
import { activities, addDays, coming, currentPeriod, dayShort, docById, doneOn, focusPeriod, isSchoolDay, lpName, medDay, monday, monthOnly, meetingWindow, toCheck, working, openLine, openPeriods, owed, plain, range, sampleCount, sampleGuide, sentPeriods, shortDay, status, plural, behind, weekday, daysBetween } from "./lib/school.ts";
import { ActivityRows, ChecklistGrid, DocLink, EventRows, MeetingCard, YearStrip } from "./SchoolParts.tsx";
import type { Read } from "./SchoolParts.tsx";
import { Records, Subject, short } from "./SchoolReport.tsx";
import MapWorksheets from "./MapWorksheets.tsx";
import type { Sender } from "./Answer.tsx";

export interface Go { calendar: (day: string) => void; periods: (lp?: string) => void; documents: () => void }

export default function SchoolNow({ h, y, today, read, go, send, can }: { h: Homeschool; y: SchoolYear; today: string; read: Read; go: Go; send: Sender; can: boolean }) {
  const [all, setAll] = useState(false);
  const [bars, setBars] = useState(false);
  const st = status(y, today);
  const cur = currentPeriod(y, today), inPeriod = !!working(y, today);
  const focus = focusPeriod(y, today);
  const open = openPeriods(y, today);
  const ss = syncState(h.sync);
  const guide = sampleGuide(y);
  const soon = coming(y, today, 4);
  const toMake = (h.media ?? []).filter((m) => !m.date || /still to come/i.test(m.note));
  const lastSent = sentPeriods(y).slice(-1)[0];
  const waiting = Object.keys(y.days).filter((d) => d <= today).reduce((a, d) => a + toCheck(y, d), 0);
  const calendar = y.docs.find((d) => d.kind === "school" && /calendar/i.test(d.title));

  return (
    <>
      {y.problems.map((x) => <div className="card need" key={x}><div className="meta">{x}.</div></div>)}
      {ss.kind === "bad" && <div className="card need"><div className="meta">Activities last arrived from Asana {agoLabel(ss.min)}.</div></div>}

      <section className={`card sc-edge ${st.tone}`}>
        <div className="sc-head"><span className="t">{st.eyebrow}</span><span className={`sc-pill solid ${st.tone}`}>{st.pill}</span></div>
        <h2 className="sc-say">{st.headline}</h2>
        {st.line && <p className="sc-p dim">{st.line}</p>}
        {!inPeriod && <YearStrip y={y} onPick={(id) => go.periods(id)} />}
        {inPeriod && cur && cur.state !== "sent" && <>
          <ChecklistGrid y={y} p={cur} today={today} read={read} />
          <p className="meta">Write first and last name and the date on each sheet. Tap a green box to see it.</p>
          <div className="row">
            {cur.log_url && <a className="btn primary" href={cur.log_url} target="_blank" rel="noreferrer">Log an activity ↗</a>}
            <DocLink doc={guide} read={read} className="btn">Sample guide</DocLink>
          </div>
        </>}
      </section>

      {open.map((p) => (
        <button type="button" className="card sc-edge warn sc-tap" key={p.id} onClick={() => go.periods(p.id)}>
          <span className="t">{lpName(p)} still needs to go to the school</span><span className="meta">{openLine(p)}</span>
        </button>))}

      {focus && !focus.meeting && focus.state !== "sent" && <MeetingCard y={y} p={focus} today={today}>
        <button type="button" onClick={() => go.calendar(meetingWindow(y, focus, today).day)}>See {monthOnly(meetingWindow(y, focus, today).day)}</button>
      </MeetingCard>}

      {!inPeriod && focus && focus.state !== "sent" && <>
        <h2>What {lpName(focus)} will need</h2>
        <div className="card">
          <div className="t">One sample per subject, per child</div>
          <div className="meta">{lpName(focus)}: {range(focus.start, focus.end)}, {plural(focus.school_days, "school day")}</div>
          <ChecklistGrid y={y} p={focus} today={today} read={read} />
          <p className="meta"><b>On every sheet:</b> first and last name, and the date. Only school days count, so nothing dated before {shortDay(focus.start)}.</p>
        </div>
      </>}

      {inPeriod && cur && <ThisWeek y={y} today={today} go={go} />}
      {inPeriod && cur && <SoFar h={h} y={y} today={today} bars={bars} setBars={setBars} />}

      {inPeriod && cur && (() => {
        const rows = activities(y, cur.start, today);
        const pending = h.week?.pending ?? 0;
        return <>
          <div className="sc-row-h"><h2>Latest activities</h2>{h.records?.total ? <button type="button" className="link" aria-expanded={all} onClick={() => setAll(!all)}>{all ? "Fewer" : `All ${h.records.total}`}</button> : null}</div>
          {pending ? <div className="card need"><div className="t">{plural(pending, "activity", "activities")} to confirm</div><div className="meta">Do this on the desktop.</div></div> : null}
          {all && h.records ? <Records r={h.records} />
            : rows.length ? <ActivityRows rows={rows.slice(0, 3)} /> : <div className="card"><div className="meta">Nothing logged yet this period.</div></div>}
        </>;
      })()}

      {h.attach?.items.length ? <MapWorksheets a={h.attach} send={send} can={can} /> : null}

      {inPeriod && cur && cur.state !== "sent" && (() => {
        const n = sampleCount(cur), need = owed(cur);
        return <>
          <h2>Send to the school</h2>
          <button type="button" className="card sc-tap sc-line" onClick={() => go.periods(cur.id)}>
            <span className="sc-what2"><span className="t">Submit {lpName(cur)}</span>
              <span className="meta">{need.length === 1 ? `Opens when ${need[0].kid}’s ${need[0].subject} sample is in` : need.length ? "Opens when every sample is in" : "Ready to review"}</span></span>
            <span className={`sc-pill ${need.length ? "" : "ok"}`}>{n.have} of {n.need} samples</span>
          </button>
        </>;
      })()}

      {!inPeriod && <>
        {waiting ? <div className="card need"><div className="t">{plural(waiting, "activity", "activities")} to confirm</div><div className="meta">Logged but not confirmed yet. Do this on the desktop.</div></div> : null}
        {soon.length ? <>
          <div className="sc-row-h"><h2>Coming up</h2><button type="button" className="link" onClick={() => go.calendar(today)}>Calendar ›</button></div>
          <EventRows y={y} events={soon} onDay={go.calendar} />
        </> : null}
        {toMake.length ? <>
          <h2>Worksheet still to make</h2>
          <div className="card">{toMake.map((m) => <div key={m.title}><div className="t">{m.title}</div><div className="meta">{plain(m.note || m.kind)}</div></div>)}</div>
        </> : null}
        <h2>Quick links</h2>
        <div className="folds">
          {focus?.log_url && <a className="sc-link out" href={focus.log_url} target="_blank" rel="noreferrer"><span className="sc-what2"><span>Log an activity</span><span className="meta">Opens “{lpName(focus)} activities” in Asana</span></span></a>}
          {lastSent && <button type="button" className="sc-link" onClick={go.documents}><span className="sc-what2"><span>{lpName(lastSent)} reports and samples</span><span className="meta">What the school has</span></span></button>}
          {calendar && <DocLink doc={docById(y, calendar.id)} read={read} className="sc-link">{calendar.title}</DocLink>}
        </div>
      </>}
    </>
  );
}

function ThisWeek({ y, today, go }: { y: SchoolYear; today: string; go: Go }) {
  const start = monday(today);
  const days = Array.from({ length: 7 }, (_, i) => addDays(start, i))
    .filter((d) => weekday(d) % 6 !== 0 || y.days[d] || d === today);
  return (
    <>
      <div className="sc-row-h"><h2>This week</h2><button type="button" className="link" onClick={() => go.calendar(today)}>Calendar ›</button></div>
      <div className="sc-week" style={{ gridTemplateColumns: `repeat(${days.length}, minmax(0, 1fr))` }}>
        {days.map((d) => {
          const check = toCheck(y, d), done = doneOn(y, d), booked = (y.days[d]?.items.length ?? 0) - done;
          const off = !isSchoolDay(y.events, d) && weekday(d) % 6 !== 0;
          return (
            <button type="button" key={d} className={`${d === today ? "is-today" : ""}${done ? " done" : ""}${off ? " off" : ""}`} aria-label={`${medDay(d)}: ${done ? `${done} done` : off ? "no school" : "nothing logged"}`} onClick={() => go.calendar(d)}>
              <small>{d === today ? "Today" : dayShort(d)}</small><b>{+d.slice(8)}</b><span>{check ? `${check} to check` : done ? `${done} done` : booked > 0 ? "Class" : off ? "Off" : " "}</span>
            </button>);
        })}
      </div>
    </>
  );
}

function SoFar({ h, y, today, bars, setBars }: { h: Homeschool; y: SchoolYear; today: string; bars: boolean; setBars: (b: boolean) => void }) {
  const p = currentPeriod(y, today)!;
  const day = Math.min(p.school_days, p.school_days - p.school_days_left + (isSchoolDay(y.events, today) ? 1 : 0));
  // the snapshot can be a day old: never count past what the dates allow
  const shown = Math.max(0, Math.min(day, daysBetween(p.start, today) + 1));
  const rows = h.lp_subjects ?? [];
  const late = shown >= 4 ? behind(rows) : [];
  return (
    <>
      <h2>{lpName(p)} so far</h2>
      <div className="card">
        <div className="sc-head"><span className="t">Day {shown} of {p.school_days}</span><span className="meta">ends {medDay(p.end)}</span></div>
        <div className="sc-dots" role="img" aria-label={`Day ${shown} of ${p.school_days}`}>{Array.from({ length: p.school_days }, (_, i) => <i key={i} className={i < shown ? "on" : ""} />)}</div>
        {!rows.length ? <div className="meta">No minutes logged yet.</div> : <>
          {shown >= 4 && <div className="t">{late.length ? `${rows.length - late.length} of ${rows.length} subjects are on pace` : `All ${rows.length} subjects are on pace`}</div>}
          {!bars && late.map((r) => <div key={r.subject}>
            <div className="sc-head"><span>{short(r.subject)}</span><span className={`hs-pace ${pace(r)}`}>{r.short} min behind</span></div>
            <div className="hs-track"><i className="hs-done" style={{ width: `${Math.min(100, (100 * r.logged) / r.target)}%` }} /><i className="hs-tick" style={{ left: `${Math.min(100, (100 * r.expected) / r.target)}%` }} /></div>
          </div>)}
          {bars && rows.map((r) => <Subject key={r.subject} r={r} />)}
          {(late.length > 0 || bars) && <div className="meta">The upright mark is where today should be.</div>}
          <button type="button" className="link" aria-expanded={bars} onClick={() => setBars(!bars)}>{bars ? "Hide subjects" : `See all ${rows.length} subjects`}</button>
        </>}
      </div>
    </>
  );
}
