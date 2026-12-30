import { test } from "node:test";
import assert from "node:assert/strict";
import { addedRows, isNews, parseAdded, placeLine, pruneAdds } from "./quickadd.ts";
import type { Added, QuickPayload } from "./quickadd.ts";
import { quickAdd, quickChange, quickUndo } from "./inbox.ts";
import { heldLabel } from "./outbox.ts";

const now = new Date("2026-10-28T20:00:00Z"), t = now.getTime();
const ID = "11111111-2222-3333-4444-555555555555", ID2 = "22222222-2222-3333-4444-555555555555";
const head = { v: 1, id: ID, created: "2026-10-28T20:00:00.000Z", kind: "quick_add" };
const filed: Added = { id: ID, at: "2026-10-28T20:00:05+00:00", state: "filed", title: "Fix the tap", area: "house", due: "2026-10-30", guessed: ["due"], why: "" };
const q = (p: unknown) => p as QuickPayload;

test("quick_add carries exactly the fields Bench's schema accepts", () => {
  assert.deepEqual(quickAdd(" Fix the tap ", "", "", now, ID), { ...head, text: "Fix the tap", area: "", due: "" });
  assert.deepEqual(quickChange(ID2, "Fix it", "awt", "2026-10-31", now, ID), { ...head, of: ID2, text: "Fix it", area: "awt", due: "2026-10-31" });
  assert.deepEqual(quickUndo(ID2, now, ID), { ...head, of: ID2, undo: true });
  assert.deepEqual([quickAdd("x"), quickChange(ID, "x", "awt", ""), quickUndo(ID)].map(heldLabel), ["New task", "Change", "New task taken back"]);
});

test("a new task shows at once, then as Bench filed it", () => {
  const sent = [q(quickAdd("fix the tap", "", "", now, ID))];
  assert.deepEqual(addedRows([], sent, t).map((r) => [r.title, r.busy]), [["fix the tap", "Filing"]]);
  assert.deepEqual(addedRows([filed], sent, t).map((r) => [r.title, r.busy]), [["Fix the tap", ""]]);
  assert.deepEqual(pruneAdds(sent, [filed], t), []);
});

test("a change and an undo show until Bench has done them, and a refused change gives up", () => {
  const ch = q(quickChange(ID, "Fix the tap", "awt", "2026-10-30", now, ID2)), un = q(quickUndo(ID, now, ID2));
  assert.deepEqual(addedRows([filed], [ch], t).map((r) => [r.area, r.busy, r.guessed]), [["awt", "Changing", []]]);
  assert.deepEqual(pruneAdds([ch], [{ ...filed, area: "awt" }], t), []);
  assert.equal(addedRows([filed], [un], t)[0].busy, "Taking it back");
  assert.deepEqual(addedRows([{ ...filed, state: "undone" }], [un], t), []);
  assert.equal(addedRows([filed], [ch], t + 2 * 3600e3)[0].busy, "");
});

test("the place line says what was only a default, and only his own new task is on Today, for ten minutes", () => {
  assert.equal(placeLine(filed), "House · due Fri, Oct 30 (no day given)");
  const [r] = addedRows([filed], [], t), mine = new Set([ID]);
  assert.equal(isNews(r, mine, t), true);
  assert.equal(isNews(r, mine, t + 11 * 60e3), false);
  assert.equal(isNews(r, new Set(), t), false);
});

test("an older Bench, or a broken file, has no added tasks", () => {
  assert.deepEqual([parseAdded('{"v":1,"cards":{}}'), parseAdded("no"), parseAdded("null")], [[], [], []]);
});
