import { test } from "node:test";
import assert from "node:assert/strict";
import { ageMark, deskDue, pendingSummary, setInboxMarks, stateMark } from "./status.ts";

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

test("late, due today, stale, and the desk's weekday deadline", () => {
  assert.equal(ageMark("2026-12-23", undefined, now).tag, "2d late");
  assert.equal(ageMark("2026-12-25", undefined, now).tag, "Due today");
  assert.equal(ageMark("", "2026-12-10", now).tag, "Waiting 15d");
  assert.equal(ageMark("2026-12-30", "2026-12-24", now).tone, "");
  assert.equal(deskDue("Fri 23:00", now).tag, "Due 11 PM");
  assert.equal(deskDue("Sat 09:00", now).tag, "");
});
