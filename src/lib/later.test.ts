import { test } from "node:test";
import assert from "node:assert/strict";
import { laterDays } from "./later.ts";

const wed = new Date(2026, 9, 28, 22, 0), fri = new Date(2026, 9, 30, 9, 0), sat = new Date(2026, 9, 31, 9, 0);

test("tomorrow and the weekend, never past the due date", () => {
  assert.deepEqual(laterDays("2026-11-20", wed)?.days, [{ label: "Tomorrow", until: "2026-10-29" }, { label: "This weekend", until: "2026-10-31" }]);
  assert.deepEqual(laterDays("2026-10-30", wed)?.days.map((d) => d.until), ["2026-10-29"]);
  assert.equal(laterDays("2026-10-28", wed), null);
  assert.equal(laterDays(undefined, wed), null);
});

test("on a Friday tomorrow is the weekend; on a Saturday the next one is offered", () => {
  assert.deepEqual(laterDays("2026-11-20", fri)?.days, [{ label: "Tomorrow, Sat", until: "2026-10-31" }]);
  assert.deepEqual(laterDays("2026-11-20", sat)?.days.map((d) => d.label), ["Tomorrow", "Next Saturday"]);
});
