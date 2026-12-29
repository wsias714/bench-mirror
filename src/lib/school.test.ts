import { test } from "node:test";
import assert from "node:assert/strict";
import { grid, halfway, meetingWindow, monthCells, months, nextSchoolDay, owed, status, subjectShare } from "./school.ts";
import type { SchoolKid, SchoolPeriod, SchoolYear } from "./snapshot.ts";

const kid = (name: string, more: Partial<SchoolKid> = {}): SchoolKid => ({ name, missing: ["Science", "Social Studies"], minutes: 0, days: 0, entries: 0, subjects: [], samples: [], report: null, ...more });
const period = (id: string, start: string, end: string, more: Partial<SchoolPeriod> = {}): SchoolPeriod => ({
  id, label: `Learning Period ${id.slice(2)}`, start, end, state: "next", school_days: 19, school_days_left: 19, due: end, need: 2, meeting: null, folder_url: "", log_url: "",
  kids: [kid("A"), kid("W")], ...more,
});
const sent = period("LP3", "2026-11-09", "2026-12-18", { state: "sent" });
const next = period("LP4", "2027-01-04", "2027-01-29");
const year = (periods = [sent, next]): SchoolYear => ({
  today: "2026-12-28", phase: { kind: "break", label: "", until: "" }, periods, days: {}, classes: [], docs: [], upload_url: "", problems: [],
  events: [
    { date: "2026-12-19", end: "2027-01-03", kind: "off", title: "Winter Break" },
    { date: "2027-01-04", end: "", kind: "period", title: "LP4 starts" },
    { date: "2027-01-18", end: "", kind: "off", title: "Martin Luther King, Jr. Day" },
    { date: "2027-01-29", end: "", kind: "due", title: "LP4 ends: samples due" },
  ],
});

test("a break says when school is back and that nothing is due", () => {
  const s = status(year(), "2026-12-28");
  assert.equal(s.headline, "School is back Monday, January 4");
  assert.equal(s.tone, "ok");
  assert.match(s.line, /^7 days from now\. LP 3 is submitted\.$/);
  assert.equal(nextSchoolDay(year().events, "2026-12-28"), "2027-01-04");
});

test("a period counts what is owed and gets louder as the date nears", () => {
  assert.equal(status(year(), "2027-01-05").headline, "LP 4: Science and Social Studies for A and W");
  assert.equal(status(year(), "2027-01-05").tone, "navy");
  assert.equal(status(year(), "2027-01-25").pill, "4 things missing");
  const sample = (subject: string) => ({ subject, date: "2027-01-12", where: "ready" as const, doc: "d", problem: "" });
  const nearly = year([sent, { ...next, state: "now", kids: [
    kid("A", { missing: [], samples: [sample("Science"), sample("Social Studies")] }),
    kid("W", { missing: ["Social Studies"], samples: [sample("Science")] })] }]);
  assert.equal(status(nearly, "2027-01-25").headline, "W needs a Social Studies sample");
  const g = grid(nearly.periods[1], "2027-01-25");
  assert.deepEqual(g.rows.map((r) => r.label), ["Science", "Social Studies", "LP report"]);
  assert.deepEqual(g.rows[1].cells.map((c) => c.kind), ["in", "missing"]);
  assert.deepEqual(g.rows[2].cells.map((c) => c.kind), ["made", "made"]);
});

test("an ended period that is not sent stays in front, overdue", () => {
  const late = year([{ ...sent, state: "open" }, next]);
  assert.equal(status(late, "2026-12-28").tone, "warn");
  assert.equal(owed(late.periods[0]).length, 4);
  assert.equal(grid(late.periods[0], "2026-12-28").rows[0].cells[0].kind, "overdue");
});

test("the meeting window is the last three weeks, on school days", () => {
  assert.deepEqual(meetingWindow(year(), next, "2026-12-28"), { from: "2027-01-11", to: "2027-01-29", day: "2027-01-25", trip: null });
  assert.equal(halfway(next, year().events), "2027-01-19");
});

test("the month is whole weeks, Monday first, with words in the cells", () => {
  const cells = monthCells(year(), "2027-01");
  assert.equal(cells.length % 7, 0);
  assert.equal(cells[0].date, "2026-12-28");
  const on = (d: string) => cells.find((c) => c.date === d)!;
  assert.equal(on("2027-01-04").tags[0].text, "Starts");
  assert.equal(on("2027-01-29").tags[0].text, "Due");
  assert.equal(on("2027-01-18").note, "Off");
  assert.equal(on("2027-01-01").note, "Break");
  assert.equal(on("2027-01-19").note, "Halfway");
  assert.deepEqual(months(year(), "2026-12-28"), ["2026-11", "2026-12", "2027-01"]);
});

test("a subject passes only when both children passed it", () => {
  const p = period("LP1", "2026-09-02", "2026-10-02", { kids: [
    kid("A", { subjects: [{ subject: "Math", minutes: 300, target: 288 }] }), kid("W", { subjects: [{ subject: "Math", minutes: 144, target: 288 }] })] });
  assert.deepEqual(subjectShare(p), [{ subject: "Math", pct: 50 }]);
});

test("the due day and after it are never green while unsent", () => {
  const sample = (subject: string) => ({ subject, date: "2027-01-12", where: "ready" as const, doc: "d", problem: "" });
  const full = (name: string) => kid(name, { missing: [], samples: [sample("Science"), sample("Social Studies")] });
  const y = year([sent, { ...next, state: "now", due: "2027-01-27", meeting: { date: "2027-01-27", time: "10:00" }, kids: [full("A"), full("W")] }]);
  assert.equal(status(y, "2027-01-26").tone, "ok");
  assert.equal(status(y, "2027-01-27").pill, "Send today");
  assert.equal(status(y, "2027-01-28").tone, "bad");
});

test("the offered meeting day skips classes and trips", () => {
  const y = year();
  y.events.push({ date: "2027-01-25", end: "", kind: "class", title: "c" }, { date: "2027-01-26", end: "2027-01-29", kind: "trip", title: "t" });
  const w = meetingWindow(y, next, "2026-12-28");
  assert.equal(w.to, "2027-01-25");
  assert.equal(w.day, "2027-01-22");
  assert.equal(w.trip?.title, "t");
});
