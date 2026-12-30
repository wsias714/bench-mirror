/* The TWM tab's first screen. Bench works out what waits, in what order, and what already ran (src/twm_brief.py, the same
   result the desktop draws); this file only turns it into words and counts them from this phone's day. */

import type { NeedCard, Twm } from "./snapshot.ts";

export type TwmGroup = "waits" | "due" | "open" | "checkin" | "interview";
export interface TwmItem {
  t: "decision" | "desk" | "task" | "iv" | "client"; id: string; set?: string; head: string; rest: string; group: TwmGroup;
  asked: string; due: string; was: string; label: string; say: string; stands?: string; ran: boolean; pick: boolean;
}
export interface TwmNight { date: string; state: "ok" | "failed" | "plan" | "none"; moved: number | null }
export interface TwmBrief {
  items: TwmItem[]; count: number; reading: number;
  night: { built: { area: string; title: string; line: string }[]; dropped: { area: string; title: string; why: string; line: string }[] };
  nights: TwmNight[]; plan_written: string; plan_stale: boolean;
  two_weeks: { i: number; status: string; head: string; when: string; was: string; who: string; you: boolean }[];
}

const DOW = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const WEEKDAY = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const parts = (iso: string) => /^(\d{4})-(\d\d)-(\d\d)/.exec(iso ?? "");

export function shortDay(iso: string): string {
  const x = parts(iso);
  return x ? `${+x[3]} ${MON[+x[2] - 1]}` : "";
}
export function weekDay(iso: string): string {
  const x = parts(iso);
  return x ? DOW[new Date(Date.UTC(+x[1], +x[2] - 1, +x[3])).getUTCDay()] : "";
}
export const longDay = (iso: string) => (parts(iso) ? `${weekDay(iso)} ${shortDay(iso)}` : "");

/** Whole days from today to that date, by the phone's calendar: negative once it has passed. */
export function daysTo(iso: string, now: number): number | null {
  const x = parts(iso);
  if (!x) return null;
  const t = new Date(now);
  return Math.round((Date.UTC(+x[1], +x[2] - 1, +x[3]) - Date.UTC(t.getFullYear(), t.getMonth(), t.getDate())) / 86_400_000);
}
const days = (n: number) => `${n} day${n === 1 ? "" : "s"}`;
export const left = (n: number) => (n < 0 ? `${days(-n)} late` : n === 0 ? "today" : `${days(n)} left`);

/** The two short words beside a row: how long a question has been open, or when a task is due. */
export function ageOf(i: TwmItem, now: number): [string, string] | null {
  const since = daysTo(i.asked, now);
  if (since !== null) return since < 0 ? ["Open", days(-since)] : ["Asked", "today"];
  return i.due ? ["Due", shortDay(i.due)] : null;
}

/** "Mon 23:00" as "Mon 11 PM". */
export function clock(due: string | undefined): string {
  const x = /^(\w{3}) (\d\d):(\d\d)$/.exec(due ?? "");
  if (!x) return due ?? "";
  const h = +x[2];
  return `${x[1]} ${h % 12 || 12}${x[3] === "00" ? "" : `:${x[3]}`} ${h < 12 ? "AM" : "PM"}`;
}

/** The list when a snapshot carries none: every open thing, headline only, so it can still be answered. */
export function basicBrief(t: Pick<Twm, "desk" | "actions" | "decisions_waiting">, needs: Pick<NeedCard, "id" | "kind" | "title">[]): TwmBrief {
  const item = (kind: TwmItem["t"], id: string, head: string, group: TwmGroup, set?: string): TwmItem =>
    ({ t: kind, id, set, head, group, rest: "", asked: "", due: "", was: "", label: "", say: "", ran: false, pick: false });
  const items = [
    ...(t.decisions_waiting ?? []).filter((q) => !q.answer).map((q) => item("decision", q.id, q.q, "open")),
    ...(t.desk?.available ? t.desk.questions ?? [] : []).filter((q) => !q.answer).map((q) => item("desk", q.id, q.text, "checkin", t.desk?.id)),
    ...(t.actions?.items ?? []).filter((a) => a.kind !== "pdf" && a.kind !== "checkin" && !a.info).map((a) => item("task", a.id, a.title, "open")),
    ...needs.filter((c) => c.kind === "twm_interview").map((c) => item("iv", c.id, c.title, "interview")),
  ];
  return { items, count: items.length, reading: (t.actions?.items ?? []).filter((a) => a.kind === "pdf").length,
    night: { built: [], dropped: [] }, nights: [], plan_written: "", plan_stale: false, two_weeks: [] };
}

export interface TwmSection { key: string; title: string; note: string; items: TwmItem[] }

/** The list in reading order, one heading per due date, then the check-in and the interview. */
export function sections(items: TwmItem[], deskDue: string | undefined, now: number): TwmSection[] {
  const out: TwmSection[] = [];
  const put = (key: string, title: string, note: string, i: TwmItem) => {
    const s = out.find((x) => x.key === key);
    if (s) s.items.push(i); else out.push({ key, title, note, items: [i] });
  };
  for (const i of items) {
    if (i.group === "waits") put("waits", "Stopped until you answer", "", i);
    else if (i.group === "due") { const n = daysTo(i.due, now); put(`due:${i.due}`, i.due ? `Due ${longDay(i.due)}` : "Due", n === null ? "" : left(n), i); }
    else if (i.group === "open") put("open", "No date", "", i);
    else if (i.group === "checkin") {
      const ran = items.some((x) => x.group === "checkin" && x.ran);
      put("checkin", ran ? "Check-in: TWM went ahead" : "Check-in", deskDue ? `${ran ? "was due" : "due"} ${clock(deskDue)}` : "", i);
    } else put("interview", "Interview: TWM is assuming", "", i);
  }
  return out;
}

export interface TwmHero { tone: "ok" | "warn" | "bad"; pill: string; say: string; line: string }

/** The first thing on the tab, counted from what is still his to answer. */
export function hero(items: TwmItem[], now: number): TwmHero {
  if (!items.length) return { tone: "ok", pill: "Clear", say: "Nothing needs you", line: "TWM will put anything new here." };
  const dated = items.filter((i) => i.due).map((i) => ({ i, n: daysTo(i.due, now) ?? 0 })).sort((a, b) => a.n - b.n);
  const late = dated.filter((d) => d.n < 0);
  const first = late.length ? late : dated.filter((d) => d.n === dated[0].n);
  const thing = (n: number) => `${n} thing${n === 1 ? " is" : "s are"}`;
  let say = `${items.length} thing${items.length === 1 ? " waits" : "s wait"} on you, none with a date`, tone: TwmHero["tone"] = "warn";
  if (late.length) { say = `${thing(late.length)} late`; tone = "bad"; }
  else if (first.length) {
    const n = first[0].n;
    say = `${thing(first.length)} due ${n === 0 ? "today" : n === 1 ? "tomorrow" : n < 7 ? WEEKDAY[DOW.indexOf(weekDay(first[0].i.due))] : longDay(first[0].i.due)}`;
  } else if (items.some((i) => i.group === "waits")) say = "Work is stopped until you answer";
  const rest = items.filter((i) => !first.some((d) => d.i === i));
  const leaning = rest.length > 0 && rest.every((i) => (i.t === "desk" || i.t === "iv") && !i.due);
  const line = !rest.length ? "" : leaning
    ? `The other ${rest.length} are questions. TWM is working on its own lean for those until you answer.`
    : first.length ? `${rest.length} more below.` : "Each one is below.";
  return { tone, pill: `${items.length} open`, say, line };
}
