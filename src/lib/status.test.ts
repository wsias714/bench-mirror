import { test } from "node:test";
import assert from "node:assert/strict";
import { ageMark, deskDue, onThisDay, pendingSummary, setInboxMarks, stateMark } from "./status.ts";
import { planToday } from "./snapshot.ts";
import type { NeedCard, Snapshot } from "./snapshot.ts";

const now = new Date(2026, 11, 25, 20, 0).getTime(); // a Friday

test("sent stays sent while Bench holds it, however long ago the phone sent it", () => {
  setInboxMarks({ waiting: [{ key: "d:s:q1", why: "twm_running" }] });
  const m = stateMark("d:s:q1", false, 0);
  assert.equal(m.tone, "sent");
  assert.match(m.line, /TWM is running/);
  assert.deepEqual(pendingSummary([["d:s:q1", 0], ["d:s:q2", 0]]), { n: 1, running: true });
});

test("accepted wins; a refusal after the send shows, and a newer send covers it", () => {
  setInboxMarks({ refused: [{ key: "q:Q1", why: "closed", at: new Date(now).toISOString() }] });
  assert.equal(stateMark("q:Q1", true, 0).tone, "done");
  assert.equal(stateMark("q:Q1", false, now - 600_000).tone, "bad");
  assert.equal(stateMark("q:Q1", false, now + 600_000).tone, "sent");
  setInboxMarks();
  assert.equal(stateMark("q:Q1", false, 0).tone, "");
});

test("a snapshot from New Year's Eve read on January 1 counts from January 1", () => {
  const ev = (id: string, due: string, days: number | null) => ({ id, title: id, domain: "house", due, days, bucket: "" });
  const card = (id: string, due: string) => ({ id, kind: "bench_item", title: id, context: "", since: "", due, group: "upkeep" }) as NeedCard;
  const s = {
    today: { counts: { overdue: 0, upcoming: 2, active: 0 }, top: [ev("tax", "2027-01-01", 1), ev("later", "2027-01-15", 15)], outstanding: [ev("undated", "", null)] },
    week: [ev("tax", "2027-01-01", 1)],
    state: { available: true, rows: [{ key: "house", next: { title: "tax", due: "2027-01-01", days: 1 } }, { key: "awt", next: null }] },
    needs: { available: true, items: [card("a", "2027-01-01"), card("b", "2027-01-15"), card("c", "")] },
  } as unknown as Pick<Snapshot, "today" | "week" | "state" | "needs">;
  assert.deepEqual(planToday(s).nowRows, []);                               // what the phone used to show: nothing due
  const eve = onThisDay(s, new Date(2026, 11, 31, 17).getTime()), jan1 = onThisDay(s, new Date(2027, 0, 1, 7).getTime());
  assert.deepEqual(eve.today, s.today);                                     // same day: nothing changes, also after 4 pm (UTC is a day ahead)
  assert.deepEqual([...jan1.today.top, ...jan1.today.outstanding].map((e) => e.days), [0, 14, null]);
  const p = planToday(jan1);
  assert.deepEqual([p.nowRows.map((e) => e.id), p.dueNow], [["tax"], 1]);
  assert.deepEqual([jan1.week[0].days, jan1.state?.rows?.[0].next?.days, jan1.state?.rows?.[1].next], [0, 0, null]);
  assert.deepEqual(jan1.needs?.items?.map((c) => !!c.due_now), [true, false, false]);
});

test("late, due today, stale, and the desk's weekday deadline", () => {
  assert.equal(ageMark("2026-12-23", undefined, now).tag, "2d late");
  assert.equal(ageMark("2026-12-25", undefined, now).tag, "Due today");
  assert.equal(ageMark("", "2026-12-10", now).tag, "Waiting 15d");
  assert.equal(ageMark("2026-12-30", "2026-12-24", now).tone, "");
  assert.equal(deskDue("Fri 23:00", now).tag, "Due 11 PM");
  assert.equal(deskDue("Sat 09:00", now).tag, "");
});
