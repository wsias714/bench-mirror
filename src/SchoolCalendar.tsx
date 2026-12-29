/* School's month: words in the cells, the tapped day underneath, then the rest of the month and the rest of the year. */
import { useState } from "react";
import type { SchoolYear } from "./lib/snapshot.ts";
import { activities, docById, eventText, focusPeriod, halfway, laterEvents, longDay, lpName, meetingWindow, monthCells, monthName, monthOnly, months, onBreak } from "./lib/school.ts";
import { ActivityRows, DocLink, EventRows, MeetingCard } from "./SchoolParts.tsx";
import type { Read } from "./SchoolParts.tsx";

const HEAD = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

export default function SchoolCalendar({ y, today, day, onDay, read }: { y: SchoolYear; today: string; day: string; onDay: (d: string) => void; read: Read }) {
  const all = months(y, today);
  const [ym, setYm] = useState(day.slice(0, 7));
  const at = all.indexOf(ym);
  const cells = monthCells(y, ym);
  const pick = (d: string) => { onDay(d); setYm(d.slice(0, 7)); };
  // Paging moves the day panel with it: today in this month, else the month's first dated day.
  const page = (m: string) => pick(m === today.slice(0, 7) ? today : y.events.find((e) => e.date.slice(0, 7) === m && e.kind !== "off")?.date ?? `${m}-01`);
  const kinds = new Set(cells.filter((c) => c.inMonth).flatMap((c) => [...c.tags.map((t) => t.kind === "done" || t.kind === "check" ? t.kind : t.text), c.trip ? "Trip" : "", c.kind === "off" ? "off" : ""]));
  const key = ([["Starts", "start", "LP starts / ends"], ["Class", "class", "Class"], ["Due", "due", "Due"], ["Meeting", "due", "Meeting"], ["done", "done", "Done"], ["check", "check", "To confirm"], ["Trip", "trip", "Trip"], ["off", "off", "No school"]] as const)
    .filter(([k]) => kinds.has(k) || (k === "Starts" && kinds.has("Ends")));

  const onIt = y.events.filter((e) => e.date <= day && day <= (e.end || e.date));
  const rows = activities(y, day, day);
  const booked = (y.days[day]?.items ?? []).filter((i) => i.state === "booked").map((i) => ({ date: day, ...i }));
  const sheets = y.docs.filter((d) => d.kind === "sample" && d.date === day);
  const after = y.events.filter((e) => e.date.slice(0, 7) === ym && e.date > day);
  const later = laterEvents(y, ym).filter((e) => e.date > day);
  const focus = focusPeriod(y, today);
  const book = focus && !focus.meeting && focus.state !== "sent" && meetingWindow(y, focus, today).day.slice(0, 7) === ym ? focus : null;

  return (
    <>
      <div className="sc-month">
        <h2>{monthName(ym)}</h2>
        <button type="button" onClick={() => pick(today)}>Today</button>
        <button type="button" aria-label="Previous month" disabled={at <= 0} onClick={() => page(all[at - 1])}>‹</button>
        <button type="button" aria-label="Next month" disabled={at < 0 || at >= all.length - 1} onClick={() => page(all[at + 1])}>›</button>
      </div>
      <div className="sc-cal">
        {HEAD.map((d) => <b key={d}>{d}</b>)}
        {cells.map((c) => (
          <button type="button" key={c.date} aria-label={c.label} aria-pressed={c.date === day}
            className={`${c.kind}${c.inMonth ? "" : " other"}${c.date === day ? " sel" : ""}${c.date === today ? " is-today" : ""}${c.trip ? ` trip-${c.trip}` : ""}`}
            onClick={() => pick(c.date)}>
            <span className="n">{+c.date.slice(8)}</span>
            {c.tags.map((t, i) => <em key={i} className={t.kind}>{t.text}</em>)}
            {c.note ? <small>{c.note}</small> : null}
          </button>))}
      </div>
      <div className="sc-key">{key.map(([k, cls, label]) => <span key={k}><i className={cls} />{label}</span>)}</div>

      <h2>{longDay(day)}</h2>
      {y.periods.filter((p) => halfway(p, y.events) === day).map((p) => <div className="meta" key={p.id}>Halfway through {lpName(p)}.</div>)}
      {onIt.length ? <div className="card sc-edge navy">{onIt.map((e, i) => { const t = eventText(e, y); return <div key={i} className="sc-dayev"><div className="t">{t.title}</div>{t.sub ? <div className="meta">{t.sub}</div> : null}</div>; })}</div> : null}
      {sheets.length ? <div className="folds">{sheets.map((d) => <DocLink key={d.id} doc={docById(y, d.id)} read={read} className="sc-link">{d.title}</DocLink>)}</div> : null}
      {rows.length ? <ActivityRows rows={rows} dated={false} /> : null}
      {booked.length && !onIt.some((e) => e.kind === "class") ? <ActivityRows rows={booked} dated={false} /> : null}
      {!onIt.length && !rows.length && !booked.length && !sheets.length &&
        <div className="card"><div className="meta">{onBreak(y, day) || y.events.some((e) => e.kind === "off" && e.date <= day && day <= (e.end || e.date)) ? "No school." : "Nothing planned."}</div></div>}

      {(after.length > 0 || book) && <>
        <h2>Rest of {monthOnly(ym)}</h2>
        {book && <MeetingCard y={y} p={book} today={today} />}
        {after.length > 0 && <EventRows y={y} events={after} onDay={pick} />}
      </>}
      {later.length > 0 && <>
        <h2>Later this year</h2>
        <EventRows y={y} events={later} onDay={pick} />
      </>}
    </>
  );
}
