/* Pieces of the School screens that show what Bench already published: subject bars, the entry list, books and movies,
   and the school-facing LP report. */
import { useState } from "react";
import type { Homeschool, HsMediaItem, HsRecord, HsSubject, LpReport } from "./lib/snapshot.ts";
import YearChart from "./YearChart.tsx";
import { plain } from "./lib/school.ts";
import { PACE_TEXT, bar, hours, mediaGroups, pace } from "./lib/homeschool.ts";

const SHORT: Record<string, string> = { "Language Arts": "Lang. Arts", "Social Studies": "Soc. Studies", "Physical Education": "P.E.", "Social-Emotional": "Soc-Emo" };
export const short = (s: string) => SHORT[s] ?? s;
export const md = (iso: string) => (iso ? `${+iso.slice(5, 7)}/${+iso.slice(8, 10)}` : "");

export function Subject({ r }: { r: HsSubject }) {
  const b = bar(r), p = pace(r);
  return (
    <div className="hs-row">
      <div className="hs-top"><span>{short(r.subject)}</span><span className={`hs-pace ${p}`}>{PACE_TEXT[p]}</span></div>
      <div className="hs-track" role="img" aria-label={`${short(r.subject)}: ${r.logged} of ${r.target} minutes logged`}>
        <i className="hs-done" style={{ width: `${b.logged}%` }} />
        <i className="hs-plan" style={{ left: `${b.logged}%`, width: `${b.planned}%` }} />
        <i className="hs-tick" style={{ left: `${b.tick}%` }} />
      </div>
      <div className="meta">{hours(r.logged)} of {hours(r.target)}{r.scheduled ? ` · ${hours(r.scheduled)} scheduled` : ""}</div>
    </div>
  );
}

const FILTERS = [["all", "All"], ["pending", "To confirm"], ["confirmed", "Confirmed"], ["upcoming", "Upcoming"]] as const;
type Filter = (typeof FILTERS)[number][0];
const inFilter = (r: HsRecord, f: Filter) => f === "all" || (f === "upcoming" ? r.future : f === "pending" ? r.status === "pending" && !r.future : r.status === f);

function Record({ r }: { r: HsRecord }) {
  const [open, setOpen] = useState(false);
  const kind = r.future ? "upcoming" : r.status;
  return (
    <div className="hs-rec">
      <button className="hs-rec-head" onClick={() => setOpen(!open)} aria-expanded={open}>
        <span className="hs-rec-date">{md(r.date)}</span>
        <span className="hs-rec-type">{r.type || "Entry"}</span>
        <span className="hs-rec-min">{r.minutes} min</span>
        <span className={`hs-badge ${kind}`}>{kind}</span>
      </button>
      {open && <div className="hs-rec-body">
        {r.text && <div>{r.text}</div>}
        <div className="meta">{r.subjects.map(short).join(" · ") || "No subject"}{r.program ? ` · ${r.program}` : ""}</div>
        <div className="meta">{r.date}{r.work_sample ? " · work sample" : ""}{r.has_file ? " · file attached" : ""}</div>
      </div>}
    </div>
  );
}

/** Every book and movie that has had a worksheet (Bench feedback 070d5afc). Read-only: Bench owns the list. */
export function MediaList({ items }: { items: HsMediaItem[] }) {
  const g = mediaGroups(items);
  const group = (label: string, rows: HsMediaItem[]) => rows.length ? (
    <div key={label}>
      <div className="t">{label} · {rows.length}</div>
      {rows.map((m, i) => <div className="hs-rec-head" style={{ gridTemplateColumns: "44px 1fr" }} key={`${m.title}-${i}`}>
        <span className="hs-rec-date">{m.date ? md(m.date) : "next"}</span>
        <span>{m.title}{m.creator ? <span className="meta"> {m.creator}</span> : null}{m.note ? <span className="meta"> · {plain(m.note)}</span> : null}</span>
      </div>)}
    </div>) : null;
  return <>
    <h2>Books &amp; movies</h2>
    <div className="card">{group("Movies", g.movies)}{group("Books", g.books)}</div>
  </>;
}

const pct = (a: number, b: number) => (b ? Math.min(100, Math.round((100 * a) / b)) : 0);

// The school report's subject colours (Bench src/lp_report.py).
const TAG_COLORS: Record<string, string> = {
  "Language Arts": "#3b82f6", Math: "#f59e0b", Science: "#10b981", "Social Studies": "#8b5cf6",
  Arts: "#ec4899", "Physical Education": "#ef4444", "Social-Emotional": "#06b6d4",
};
const tagColor = (subject: string) => TAG_COLORS[subject] ?? "#64748b";
const showSample = (n: number) => document.getElementById(`lp-sample-${n}`)?.scrollIntoView({ behavior: "smooth", block: "center" });

/** The school-facing LP report, phone-sized: what the school gets, per student, with names masked by Bench. */
export function LpReportView({ r }: { r: LpReport }) {
  const [i, setI] = useState(0);
  const [log, setLog] = useState(false);
  const st = r.students[Math.min(i, r.students.length - 1)];
  if (!st) return null;
  return (
    <>
      <h2>{r.lp.label} report</h2>
      <div className="meta">{md(r.lp.start)} – {md(r.lp.end)} ({r.lp.total_days} days) · recorded through {md(r.through)}</div>
      {r.students.length > 1 && <div className="hs-filters" role="group" aria-label="Student">
        {r.students.map((x, k) => <button key={x.label} className={k === i ? "on" : ""} aria-pressed={k === i} onClick={() => setI(k)}>{x.label}</button>)}
      </div>}
      <div className="card">
        <div className="grid3">
          <div><b>{st.activities}</b><span>activities</span></div>
          <div><b>{hours(st.minutes)}</b><span>of learning</span></div>
          <div><b>{st.days}</b><span>days active</span></div>
        </div>
        <div className="meta">Work samples on file: {st.samples_on_file} of {st.samples_required} required</div>
      </div>
      <div className="card">
        <div className="t">Minutes by subject</div>
        {st.subjects.map((x) => (
          <div className="hs-row" key={x.subject}>
            <div className="hs-top"><span>{short(x.subject)}{x.required ? " ·  required" : ""}</span><span>{x.minutes} / {x.target} min</span></div>
            <div className="hs-track" role="img" aria-label={`${short(x.subject)}: ${x.minutes} of ${x.target} minutes`}><i className="hs-done" style={{ width: `${pct(x.minutes, x.target)}%` }} /></div>
          </div>))}
      </div>
      {st.classes.length > 0 && <div className="card">
        <div className="t">Enrolled classes</div>
        {st.classes.map((c) => <div className="meta" key={c.name}>{c.name}{c.schedule ? ` · ${c.schedule}` : ""} · {c.sessions} session{c.sessions === 1 ? "" : "s"} · {c.minutes} min</div>)}
      </div>}
      {st.samples.length > 0 && <div className="card">
        <div className="t">Work samples on file</div>
        {st.samples.map((x, k) => <div className="meta" key={k} id={x.ref?.n ? `lp-sample-${x.ref.n}` : undefined}>{x.ref?.n ? <span className="hs-pill" style={{ background: tagColor(x.ref.subject) }}>{x.ref.kind} {x.ref.n}</span> : null} {md(x.date)} · {x.subjects.map(short).join(", ")}{x.activity ? ` · ${x.activity}` : ""}</div>)}
      </div>}
      <button className="link" onClick={() => setLog(!log)} aria-expanded={log}>{log ? "Hide" : "Show"} activity log ({st.log.length})</button>
      {log && <div className="card">
        {st.log.map((x, k) => <div className="hs-rec-head" style={{ gridTemplateColumns: "44px 1fr auto" }} key={k}><span className="hs-rec-date">{md(x.date)}</span><span>{x.activity}{(x.refs ?? []).map((q) => <button type="button" className="hs-pill" style={{ background: tagColor(q.subject) }} key={q.n} onClick={() => showSample(q.n)}>{q.kind} {q.n} ↑</button>)}<span className="meta"> {x.subjects.map(short).join(", ")}</span></span><span className="hs-rec-min">{x.minutes ? `${x.minutes} min` : "–"}</span></div>)}
      </div>}
      {st.year && <YearChart year={st.year} short={short} />}
    </>
  );
}

/** Every entry of the current period with the desktop's filters. */
export function Records({ r }: { r: NonNullable<Homeschool["records"]> }) {
  const [filter, setFilter] = useState<Filter>("all");
  const rows = r.rows.filter((x) => inFilter(x, filter));
  return <>
    <div className="hs-filters" role="group" aria-label="Filter entries">
      {FILTERS.map(([k, label]) => <button key={k} className={filter === k ? "on" : ""} aria-pressed={filter === k} onClick={() => setFilter(k)}>{label}</button>)}
    </div>
    <div className="card">
      {rows.length ? rows.map((x, i) => <Record key={`${x.date}-${i}`} r={x} />) : <div className="meta">Nothing in this view.</div>}
      {r.total > r.rows.length ? <div className="meta">Showing the newest {r.rows.length} of {r.total}.</div> : null}
    </div>
  </>;
}
