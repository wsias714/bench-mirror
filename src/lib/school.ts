/* Pure helpers for the School screens: what is owed, what a calendar day shows, what comes next. No browser imports,
   so node --test runs them. Dates are "YYYY-MM-DD" strings and compare as text; "today" is the phone's own date. */
import type { SchoolDoc, SchoolEvent, SchoolKid, SchoolPeriod, SchoolSample, SchoolYear } from "./snapshot.ts";

const WEEKDAY = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const WEEKDAY_LONG = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const MONTH = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

const utc = (iso: string) => Date.UTC(+iso.slice(0, 4), +iso.slice(5, 7) - 1, +iso.slice(8, 10));
export const addDays = (iso: string, n: number) => new Date(utc(iso) + n * 86400000).toISOString().slice(0, 10);
export const daysBetween = (a: string, b: string) => Math.round((utc(b) - utc(a)) / 86400000);
export const weekday = (iso: string) => new Date(utc(iso)).getUTCDay();
export const todayIso = (now: number) => {
  const d = new Date(now);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};
export const dayShort = (iso: string) => WEEKDAY[weekday(iso)] ?? "";
export const monthName = (ym: string) => `${MONTH[+ym.slice(5, 7) - 1]} ${ym.slice(0, 4)}`;
export const monthOnly = (ym: string) => MONTH[+ym.slice(5, 7) - 1] ?? "";
export const shortDay = (iso: string) => (iso ? `${MONTH[+iso.slice(5, 7) - 1]?.slice(0, 3)} ${+iso.slice(8, 10)}` : "");
export const longDay = (iso: string) => `${WEEKDAY_LONG[weekday(iso)]}, ${MONTH[+iso.slice(5, 7) - 1]} ${+iso.slice(8, 10)}`;
export const medDay = (iso: string) => `${dayShort(iso)}, ${shortDay(iso)}`;
export const range = (a: string, b: string) => (b && b !== a ? `${shortDay(a)} to ${a.slice(5, 7) === b.slice(5, 7) ? +b.slice(8, 10) : shortDay(b)}` : shortDay(a));
/** "15:00" as "3:00 PM". */
export const clock = (hm: string) => {
  const m = /^(\d{1,2}):(\d{2})$/.exec(hm);
  return m ? `${((+m[1] + 11) % 12) + 1}:${m[2]} ${+m[1] < 12 ? "AM" : "PM"}` : hm;
};
/** A note written for the desktop ("finished reading 2026-11-20; ..."), with its dates said the short way. */
export const plain = (s: string) => {
  const out = s.replace(/\d{4}-\d{2}-\d{2}/g, (d) => shortDay(d));
  return out.charAt(0).toUpperCase() + out.slice(1);
};
export const lpName = (p: { id: string }) => `LP ${p.id.replace(/^LP/, "")}`;
export const list = (xs: string[]) => (xs.length < 3 ? xs.join(" and ") : `${xs.slice(0, -1).join(", ")} and ${xs[xs.length - 1]}`);
export const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

/** The days a holiday covers. */
const offOn = (events: SchoolEvent[], iso: string) => events.find((e) => e.kind === "off" && e.date <= iso && iso <= (e.end || e.date));
export const isSchoolDay = (events: SchoolEvent[], iso: string) => weekday(iso) % 6 !== 0 && !offOn(events, iso);
export function nextSchoolDay(events: SchoolEvent[], from: string): string {
  let d = from;
  for (let i = 0; i < 120; i++, d = addDays(d, 1)) if (isSchoolDay(events, d)) return d;
  return from;
}

/** The period today falls in, and the one being worked on: it, or the next to start. */
export const currentPeriod = (y: SchoolYear, today: string) => y.periods.find((p) => p.start <= today && today <= p.end) ?? null;
export const focusPeriod = (y: SchoolYear, today: string) => currentPeriod(y, today) ?? y.periods.find((p) => p.start > today) ?? null;
/** Ended and not all in the school's folder. */
export const openPeriods = (y: SchoolYear, today: string) => y.periods.filter((p) => p.end < today && p.state !== "sent");
export const sentPeriods = (y: SchoolYear) => y.periods.filter((p) => p.state === "sent");

/** The period being worked today: the one today falls in, unless it is a holiday and nothing is left to send. */
export function working(y: SchoolYear, today: string): SchoolPeriod | null {
  const p = currentPeriod(y, today);
  return p && (!onBreak(y, today) || owed(p).length) ? p : null;
}
/** A holiday of three days or more that today sits in. */
export function onBreak(y: SchoolYear, today: string): SchoolEvent | null {
  const e = offOn(y.events, today);
  return e && daysBetween(e.date, e.end || e.date) >= 2 ? e : null;
}

export interface Owed { kid: string; subject: string; problem: string }
/** What one period still lacks: a sample per missing subject per child, then samples that can't be sent as they are. */
export function owed(p: SchoolPeriod): Owed[] {
  if (p.state === "sent") return [];
  return p.kids.flatMap((k) => k.missing.map((subject) => ({ kid: k.name, subject, problem: k.samples.find((s) => s.subject === subject && s.problem)?.problem ?? "" })));
}
export const sampleCount = (p: SchoolPeriod) => ({
  have: p.kids.reduce((a, k) => a + Math.min(p.need, new Set(k.samples.filter((s) => !s.problem).map((s) => s.subject)).size), 0),
  need: p.kids.length * p.need,
});

export type Cell =
  | { kind: "in"; date: string; doc: string }
  | { kind: "todo" | "missing" | "overdue" }
  | { kind: "fix"; why: string; doc: string }
  | { kind: "made" | "none" };
export interface Grid { kids: string[]; rows: { label: string; cells: Cell[] }[] }

const due = (p: SchoolPeriod, today: string): "todo" | "missing" | "overdue" => (today > p.due ? "overdue" : daysBetween(today, p.due) <= 7 ? "missing" : "todo");

/** The checklist: one row per sample subject either child has or still needs, then the report; one cell per child. */
export function grid(p: SchoolPeriod, today: string): Grid {
  const order = ["Language Arts", "Math", "Science", "Social Studies"];
  const rank = (s: string) => (order.indexOf(s) + 1) || order.length + 1;
  const subjects = [...new Set(p.kids.flatMap((k) => [...k.samples.map((s) => s.subject), ...(p.state === "sent" ? [] : k.missing)]))].sort((a, b) => rank(a) - rank(b));
  const cell = (k: SchoolKid, subject: string): Cell => {
    const mine = k.samples.filter((s) => s.subject === subject);
    const good = [...mine].reverse().find((s) => !s.problem);
    if (good) return { kind: "in", date: good.date, doc: good.doc };
    const bad: SchoolSample | undefined = mine[mine.length - 1];
    if (bad) return { kind: "fix", why: bad.problem, doc: bad.doc };
    return p.state !== "sent" && k.missing.includes(subject) ? { kind: due(p, today) } : { kind: "none" };
  };
  const report = (k: SchoolKid): Cell => (k.report ? { kind: "in", date: k.report.date, doc: k.report.doc }
    : { kind: "made" });
  return {
    kids: p.kids.map((k) => k.name),
    rows: [...subjects.map((s) => ({ label: s, cells: p.kids.map((k) => cell(k, s)) })), { label: "LP report", cells: p.kids.map(report) }],
  };
}

export type Tone = "ok" | "navy" | "warn" | "bad";
export interface Status { tone: Tone; pill: string; eyebrow: string; headline: string; line: string }

/** The one sentence School opens on. */
export function status(y: SchoolYear, today: string): Status {
  const rest = onBreak(y, today), open = openPeriods(y, today), now = working(y, today);
  if (!now) {
    const next = y.periods.find((p) => p.start > today);
    const back = next ? nextSchoolDay(y.events, rest ? addDays(rest.end || rest.date, 1) : addDays(today, 1)) : "";
    const eyebrow = rest ? rest.title.replace(/Winter Break/, "Winter break") : next ? "Between learning periods" : "School year finished";
    const last = sentPeriods(y).slice(-1)[0];
    const away = back ? `${plural(daysBetween(today, back), "day")} from now.` : "";
    if (open.length) {
      const p = open[open.length - 1];
      return { tone: "warn", pill: `${lpName(p)} not sent`, eyebrow, headline: `${lpName(p)} still needs to go to the school`, line: openLine(p) };
    }
    return {
      tone: "ok", pill: "Nothing due", eyebrow,
      headline: back ? `School is back ${longDay(back)}` : "The school year is done",
      line: `${away}${last ? ` ${lpName(last)} is submitted.` : ""}`.trim(),
    };
  }
  const name = lpName(now), need = owed(now), left = daysBetween(today, now.due);
  const when = now.meeting ? `Due at the teacher meeting, ${medDay(now.due)}${now.meeting.time ? `, ${clock(now.meeting.time)}` : ""}.` : `Due by ${medDay(now.due)}, when ${name} ends.`;
  const away = left === 0 ? "That is today." : left === 1 ? "That is tomorrow." : left > 1 ? `That is ${left} days away.` : "";
  const eyebrow = now.label;
  if (now.state === "sent") return { tone: "ok", pill: "Submitted", eyebrow, headline: `${name} is with the school`, line: "" };
  if (!need.length) {
    const sendIt = `Every ${name} sample is in`;
    if (left < 0) return { tone: "bad", pill: "Not sent", eyebrow, headline: `${name} has not been sent`, line: `It was due ${medDay(now.due)}. ${sendIt}.` };
    if (left === 0) return { tone: "warn", pill: "Send today", eyebrow, headline: sendIt, line: now.meeting ? `The teacher meeting is today${now.meeting.time ? `, ${clock(now.meeting.time)}` : ""}.` : `${name} ends today.` };
    return { tone: "ok", pill: "Ready to send", eyebrow, headline: sendIt, line: when };
  }
  const names = [...new Set(need.map((n) => n.kid))];
  const subjects = [...new Set(need.map((n) => n.subject))];
  if (left < 0) {
    return { tone: "bad", pill: "Overdue", eyebrow, headline: need.length === 1 ? `${need[0].kid}'s ${need[0].subject} sample is late` : `${need.length} samples are late`, line: `Was due ${medDay(now.due)}.` };
  }
  const headline = need.length === 1 ? `${need[0].kid} needs ${/^[AEIOU]/.test(need[0].subject) ? "an" : "a"} ${need[0].subject} sample`
    : names.length === 1 ? `${names[0]} needs ${list(subjects)} samples`
    : need.length === subjects.length * now.kids.length ? `${name}: ${list(subjects)} for ${list(names)}`
    : `${need.length} samples still needed for ${name}`;
  return left > 7 ? { tone: "navy", pill: `${need.length} to go`, eyebrow, headline, line: `${when} ${away}` }
    : { tone: "warn", pill: `${plural(need.length, "thing")} missing`, eyebrow, headline, line: `${when} ${away}` };
}

export function openLine(p: SchoolPeriod): string {
  const need = owed(p);
  if (need.length) return `Still needed: ${need.map((n) => `${n.kid} ${n.subject}`).join(", ")}. Send it from the desktop.`;
  return "The samples are in. Send it from the desktop.";
}

const onTrip = (y: SchoolYear, d: string) => y.events.some((e) => e.kind === "trip" && e.date <= d && d <= (e.end || e.date));

/** Where the teacher meeting can go when none is on the calendar: school days in the last three weeks of the period,
    with the day to offer (free of classes, in the last week when one is) and any trip that eats into the stretch. */
export function meetingWindow(y: SchoolYear, p: SchoolPeriod, today: string): { from: string; to: string; day: string; trip: SchoolEvent | null } {
  const first = [addDays(p.end, -18), p.start, today].sort().reverse()[0];
  const days: string[] = [];
  for (let d = first; d <= p.end; d = addDays(d, 1)) if (isSchoolDay(y.events, d) && !onTrip(y, d)) days.push(d);
  const free = days.filter((d) => !y.events.some((e) => e.kind === "class" && e.date === d));
  const day = free.find((d) => d >= addDays(p.end, -6)) ?? free[free.length - 1] ?? days[0] ?? p.end;
  const trip = y.events.find((e) => e.kind === "trip" && e.date <= p.end && (e.end || e.date) >= first) ?? null;
  return { from: days[0] ?? p.end, to: days[days.length - 1] ?? p.end, day, trip };
}
/** A Google Calendar "new event" page, filled in; nothing is added until he saves it there. */
export function meetingLink(p: SchoolPeriod, day: string): string {
  const d = day.replace(/-/g, "");
  return `https://calendar.google.com/calendar/render?action=TEMPLATE&text=${encodeURIComponent(`${lpName(p)} review meeting`)}&dates=${d}T100000/${d}T110000`;
}

/** An event's two lines: its name, then the rest. */
export function eventText(e: SchoolEvent, y: SchoolYear): { title: string; sub: string } {
  const p = y.periods.find((x) => e.title.startsWith(`${x.id} `));
  if (p && e.kind === "period") return { title: `${lpName(p)} starts`, sub: `To ${shortDay(p.end)}, ${plural(p.school_days, "school day")}` };
  if (p && e.kind === "due") return { title: `${lpName(p)} ends`, sub: p.meeting ? "" : "Work samples due" };
  if (p && e.kind === "meeting") return { title: `Teacher meeting, ${lpName(p)}`, sub: p.meeting?.time ? `${clock(p.meeting.time)}. Work samples due.` : "Work samples due" };
  if (e.kind === "off") return { title: "No school", sub: e.title };
  if (e.kind === "class") {
    const c = y.classes.find((x) => x.name === e.title);
    return { title: e.title, sub: [c?.time, c && c.last === e.date ? "Last class" : ""].filter(Boolean).join(" · ") || "Class" };
  }
  const cut = /^(.*?)(:\s+|\s+\()(.*)$/.exec(e.title);
  if (!cut) return { title: e.title, sub: "" };
  const rest = cut[2].includes("(") ? cut[3].replace(/\)$/, "") : cut[3];
  return { title: cut[1], sub: rest.charAt(0).toUpperCase() + rest.slice(1) };
}

/** The next dated things after today, classes and period ends included. */
export const coming = (y: SchoolYear, today: string, n: number) => y.events.filter((e) => e.date > today).slice(0, n);

export const halfway = (p: SchoolPeriod, events: SchoolEvent[] = []) => nextSchoolDay(events, addDays(p.start, Math.floor(daysBetween(p.start, p.end) / 2)));

export interface DayCell {
  date: string; inMonth: boolean; kind: "school" | "weekend" | "off" | "out";
  tags: { text: string; kind: "start" | "due" | "class" | "done" | "check" | "more" }[]; note: string; trip: "" | "open" | "booked"; label: string;
}
export const doneOn = (y: SchoolYear, iso: string) => (y.days[iso]?.items ?? []).filter((i) => i.state !== "booked").length;
/** Logged but not yet confirmed (the desktop does that). */
export const toCheck = (y: SchoolYear, iso: string) => (y.days[iso]?.items ?? []).filter((i) => i.state === "check").length;

/** One month, Monday first, whole weeks. */
export function monthCells(y: SchoolYear, ym: string): DayCell[] {
  const first = `${ym}-01`, lead = (weekday(first) + 6) % 7;
  const start = addDays(first, -lead);
  const count = new Date(Date.UTC(+ym.slice(0, 4), +ym.slice(5, 7), 0)).getUTCDate();
  const yearStart = y.periods[0]?.start ?? "", yearEnd = y.periods[y.periods.length - 1]?.end ?? "";
  return Array.from({ length: Math.ceil((lead + count) / 7) * 7 }, (_, i): DayCell => {
    const date = addDays(start, i);
    const evs = y.events.filter((e) => e.date === date);
    const off = offOn(y.events, date);
    const trip = y.events.find((e) => e.kind === "trip" && e.date <= date && date <= (e.end || e.date));
    const tags: DayCell["tags"] = [];
    for (const e of evs) {
      if (e.kind === "meeting") tags.push({ text: "Meeting", kind: "due" });
    }
    for (const e of evs) {
      if (e.kind === "due") {
        const p = y.periods.find((x) => e.title.startsWith(`${x.id} `));
        if (!tags.some((t) => t.text === "Meeting")) tags.push(p?.meeting ? { text: "Ends", kind: "start" } : { text: "Due", kind: "due" });
      }
      if (e.kind === "period") tags.push({ text: "Starts", kind: "start" });
    }
    if (trip && (date === trip.date || weekday(date) === 1)) tags.push({ text: "Trip", kind: "due" });
    if (evs.some((e) => e.kind === "class")) tags.push({ text: "Class", kind: "class" });
    const done = doneOn(y, date);
    const check = toCheck(y, date);
    if (check) tags.push({ text: `Check ${check}`, kind: "check" });
    else if (done) tags.push({ text: `${done} done`, kind: "done" });
    if (evs.some((e) => e.kind === "note")) tags.push({ text: "Note", kind: "start" });
    const shown = tags.length > 2 ? [tags[0], { text: `+${tags.length - 1}`, kind: "more" as const }] : tags;
    const outside = date < yearStart || date > yearEnd;
    const note = shown.length ? "" : off ? (daysBetween(off.date, off.end || off.date) >= 2 ? "Break" : "Off")
      : y.periods.some((p) => halfway(p, y.events) === date) ? "Halfway" : "";
    return {
      date, inMonth: date.slice(0, 7) === ym, tags: shown, note,
      kind: off ? "off" : weekday(date) % 6 === 0 ? "weekend" : outside ? "out" : "school",
      trip: trip ? (/not booked/i.test(trip.title) ? "open" : "booked") : "",
      label: [longDay(date), off ? off.title : "", ...tags.map((t) => t.text), trip ? "trip" : ""].filter(Boolean).join(", "),
    };
  });
}

/** The months the calendar pages through: the school year's, plus today's. */
export function months(y: SchoolYear, today: string): string[] {
  const from = [y.periods[0]?.start ?? today, today].sort()[0].slice(0, 7);
  const to = [y.periods[y.periods.length - 1]?.end ?? today, today].sort()[1].slice(0, 7);
  const out: string[] = [];
  for (let m = from; m <= to && out.length < 24; m = addDays(`${m}-28`, 7).slice(0, 7)) out.push(m);
  return out;
}

/** Dated things after the month on screen: period starts, days off, trips and planning dates. */
export const laterEvents = (y: SchoolYear, ym: string) => y.events.filter((e) => e.date.slice(0, 7) > ym && ["period", "off", "trip", "note", "meeting"].includes(e.kind));

export const monday = (iso: string) => addDays(iso, -((weekday(iso) + 6) % 7));

/** Activities logged inside a span, newest first. */
export function activities(y: SchoolYear, from: string, to: string) {
  return Object.keys(y.days).filter((d) => d >= from && d <= to).sort().reverse()
    .flatMap((date) => y.days[date].items.filter((i) => i.state !== "booked").map((i) => ({ date, ...i })));
}

/** Subjects behind a steady pace by today, worst first, with the minutes they are short. */
export function behind(rows: { subject: string; logged: number; expected: number; target: number }[]) {
  return rows.filter((r) => r.target > 0 && r.logged < r.expected * 0.75).map((r) => ({ ...r, short: r.expected - r.logged })).sort((a, b) => b.short - a.short);
}

/** A period's minutes against target per subject, taking the child who is further behind, so "passed" holds for both. */
export function subjectShare(p: SchoolPeriod): { subject: string; pct: number }[] {
  const out = new Map<string, number>();
  for (const k of p.kids) {
    for (const s of k.subjects) {
      if (s.target <= 0) continue;
      const pct = Math.round((100 * s.minutes) / s.target);
      out.set(s.subject, Math.min(out.get(s.subject) ?? pct, pct));
    }
  }
  return [...out].map(([subject, pct]) => ({ subject, pct }));
}

export const docById = (y: SchoolYear, id: string): SchoolDoc | undefined => y.docs.find((d) => d.id === id);
/** The work sample guide, however the school titles it. */
export const sampleGuide = (y: SchoolYear) => y.docs.find((d) => d.kind === "school" && /sample guide/i.test(d.title));
