import { test } from "node:test";
import assert from "node:assert/strict";
import { ageMinutes, agoLabel, dayLabel, dueLabel, isStale, localTime, parseSnapshot, pill, putOff, settled, stateAsOf, stateDue, twmDocs } from "./snapshot.ts";
import type { DeskAction } from "./snapshot.ts";

const base = {
  schema: 1, generated_at: "2026-10-23T12:00:00+00:00", stale_after_min: 45, read_only: true,
  today: { counts: { overdue: 0, upcoming: 0, active: 0 }, top: [], outstanding: [] },
  deck: [], week: [], twm: { available: false },
  threads: { as_of: "", error: "", needs_you: 0, items: [] }, inbox: { dir: "inbox", accepts: [], applied: [] },
};
const t0 = Date.parse(base.generated_at);

test("threads.pass is optional and carries keep-moving rows", () => {
  assert.equal(parseSnapshot(JSON.stringify(base)).threads.pass, undefined);
  const row = { title: "Sample item", state: "moved on", since: "2026-10-30", moved_on: true };
  const s = parseSnapshot(JSON.stringify({ ...base, threads: { ...base.threads, pass: [row] } }));
  assert.deepEqual(s.threads.pass, [row]);
});

test("threads.housekeeping is optional and carries numbered items", () => {
  assert.equal(parseSnapshot(JSON.stringify(base)).threads.housekeeping, undefined);
  const hk = { day: "2026-11-11", items: [{ n: 1, title: "Sample change", change: "a setting", verdict: "approve" }], more: 0, stale: 1, fixed: 2 };
  const s = parseSnapshot(JSON.stringify({ ...base, threads: { ...base.threads, housekeeping: hk } }));
  assert.deepEqual(s.threads.housekeeping, hk);
});

test("parseSnapshot accepts a good file and rejects bad ones", () => {
  assert.equal(parseSnapshot(JSON.stringify(base)).schema, 1);
  assert.throws(() => parseSnapshot("{}"), /schema/);
  assert.throws(() => parseSnapshot(JSON.stringify({ ...base, schema: 2 })), /newer/);
  assert.throws(() => parseSnapshot(JSON.stringify({ ...base, deck: undefined })), /missing/);
  assert.throws(() => parseSnapshot("not json"));
});

test("a UTC stamp reads on this phone's clock", () => {
  const at = new Date(2026, 11, 25, 9, 5);
  assert.equal(localTime(at.toISOString()), "09:05");
  assert.equal(localTime(at.toISOString().replace(".000Z", "+00:00")), "09:05");
  assert.equal(localTime(""), "");
});

test("age and staleness", () => {
  assert.equal(ageMinutes(base, t0 + 20 * 60000), 20);
  assert.equal(ageMinutes({ generated_at: "garbage" }), null);
  assert.equal(isStale(base, t0 + 40 * 60000), false);
  assert.equal(isStale(base, t0 + 50 * 60000), true);
  assert.equal(isStale({ generated_at: "garbage", stale_after_min: 45 }), true);
});

test("labels", () => {
  assert.equal(agoLabel(0), "just now");
  assert.equal(agoLabel(5), "5m ago");
  assert.equal(agoLabel(180), "3h ago");
  assert.equal(agoLabel(3000), "2d ago");
  assert.equal(dueLabel(-3), "3d overdue");
  assert.equal(dueLabel(0), "today");
  assert.equal(dueLabel(1), "tomorrow");
  assert.equal(dueLabel(4), "in 4d");
});

test("pill states", () => {
  const s = parseSnapshot(JSON.stringify(base));
  const o = { connected: true, loading: false, error: "", snap: s, fromCache: false };
  assert.equal(pill({ ...o, connected: false }).kind, "off");
  assert.equal(pill({ ...o, snap: null, loading: true }).kind, "syncing");
  assert.equal(pill(o, t0 + 10 * 60000).kind, "ok");
  assert.equal(pill(o, t0 + 90 * 60000).kind, "stale");
  assert.equal(pill({ ...o, fromCache: true }, t0 + 10 * 60000).kind, "offline");
  assert.equal(pill({ ...o, snap: null, error: "boom" }).text, "boom");
});

test("state is optional (older snapshot) and carries rows", () => {
  assert.equal(parseSnapshot(JSON.stringify(base)).state, undefined);
  const state = { available: true, generated_at: base.generated_at, rows: [], system: { color: "green", why: "all checks pass", checks: [] } };
  assert.deepEqual(parseSnapshot(JSON.stringify({ ...base, state })).state, state);
});

test("stateAsOf warns past two hours and on an unreadable stamp", () => {
  assert.equal(stateAsOf(base, t0 + 119 * 60000).warn, false);
  assert.equal(stateAsOf(base, t0 + 121 * 60000).warn, true);
  assert.match(stateAsOf(base, t0).label, /^as of \d\d:\d\d$/);
  assert.equal(stateAsOf({ generated_at: "garbage" }).warn, true);
  const old = { ...base, state: { generated_at: "2026-10-23T08:00:00+00:00" } };
  assert.equal(stateAsOf(old, t0).warn, true); // the state's own stamp wins
  assert.equal(stateDue(-3), "3d overdue");
  assert.equal(stateDue(null), "");
});

import { aheadLine, decisionLine, handledLine, needChip, planToday, waitingLabel } from "./snapshot.ts";
test("waiting label counts whole days from since", () => {
  const now = Date.parse("2026-11-18T09:00:00");
  assert.equal(waitingLabel("2026-11-08", now), "waiting 10d");
  assert.equal(waitingLabel("2026-11-18", now), "new today");
  assert.equal(waitingLabel("2026-11-17", now), "since yesterday");
  assert.equal(waitingLabel("", now), "");
});
test("a cut-off date shows no age", () => {
  const now = Date.parse("2026-11-18T09:00:00");
  for (const bad of ["2026", "2026-11"]) assert.equal(waitingLabel(bad, now), "", bad);
});
test("a card that arrived today is still new today in the evening", () => {
  assert.equal(waitingLabel("2026-11-18", Date.parse("2026-11-18T18:49:00")), "new today");
});

import { tabBadge } from "./snapshot.ts";
test("tab badges come from the one Needs list, threads fall back to the thread count", () => {
  const base = { threads: { as_of: "", error: "", needs_you: 4, items: [] } } as unknown as Parameters<typeof tabBadge>[0];
  assert.equal(tabBadge({ ...base, needs: { available: true, by_tab: { today: 6, twm: 2, threads: 1 } } }, "twm"), 2);
  assert.equal(tabBadge({ ...base, needs: { available: true, by_tab: { today: 6, twm: 2, threads: 1 } } }, "threads"), 1);
  assert.equal(tabBadge({ ...base, needs: { available: true, by_tab: { today: 6 } } }, "deck"), 0);
  assert.equal(tabBadge({ ...base, needs: { available: true, by_tab: { today: 6 } } }, "today"), 6);
  assert.equal(tabBadge({ ...base, needs: { available: false } }, "threads"), 4);   // old snapshot: old badge
  assert.equal(tabBadge({ ...base, needs: { available: false } }, "twm"), 0);
  assert.equal(tabBadge(null, "twm"), 0);
});

import { splitNeeds } from "./snapshot.ts";
test("needs split into his items and system upkeep; an old snapshot is all life", () => {
  const it = (id: string, group?: string) => ({ id, kind: "k", title: id, context: "", since: "", due: "", group });
  const s = splitNeeds({ available: true, items: [it("a", "life"), it("b", "upkeep"), it("c")] });
  assert.deepEqual(s.life.map((c) => c.id), ["a", "c"]);
  assert.deepEqual(s.upkeep.map((c) => c.id), ["b"]);
  assert.deepEqual(splitNeeds({ available: true }), { life: [], projects: [], upkeep: [] });
  const p = splitNeeds({ available: true, items: [{ ...it("d"), open_project: "Shed" }, it("e"), { ...it("f"), open_project: "Shed" }] });
  assert.deepEqual(p.life.map((c) => c.id), ["e"]);
  assert.deepEqual(p.projects.map((x) => [x.title, x.steps.map((c) => c.id)]), [["Shed", ["d", "f"]]]);
});

test("a recent choice says whether it applied, and why not", () => {
  assert.equal(decisionLine({ title: "Garden idea", label: "Build it", by: "phone", at: "2026-11-19T09:00", ok: true, message: "" }), "Build it · Garden idea · applied");
  assert.equal(decisionLine({ title: "Fix", label: "Approve", by: "desk", at: "", ok: false, message: "the file changed" }), "Approve · Fix · did not apply: the file changed");
});

test("a card's chip is Bench's tag in plain words, never a raw kind name (Bench 11-20)", () => {
  assert.equal(needChip({ kind: "thread_waiting", label: "Task + Thread" }), "Task + Thread");
  assert.equal(needChip({ kind: "bench_item" }), "Task");
  assert.equal(needChip({ kind: "some_new_kind" }), "Item");
  assert.equal(needChip({ kind: "registry_held" }), "Held change"); // a held seed change: text only, its buttons are desk-only
});

test("what the nightly loop handled reads as one line each", () => {
  assert.equal(handledLine({ what: "Closed", title: "Sample bill", at: "2026-11-24T04:05", undone: false, id: "r1" }), "Closed · Sample bill");
  assert.equal(handledLine({ what: "Moved", title: "Sample bill", at: "", undone: true, id: "r2" }), "Moved · Sample bill · undone");
});

test("what is about to slip reads as one line each", () => {
  assert.equal(aheadLine({ why: "Due soon, nothing moving it", title: "Sample", when: "2026-11-24" }), "Due soon, nothing moving it · Sample · 11-24");
  assert.equal(aheadLine({ why: "Two cards on one matter", title: "Sample", when: "" }), "Two cards on one matter · Sample");
});

import { cardFace, phoneLink } from "./snapshot.ts";
test("a card shows its shape; one from an older snapshot falls back to its own context and dates", () => {
  const base = { id: "a", kind: "bench_item", title: "T", context: "old line", since: "", due: "2027-01-05" };
  assert.deepEqual(cardFace({ ...base, area: "AWT · Rent", status: "Overdue · 2 days", does: "", facts: [["Due", "Jan 5"]] }),
    { area: "AWT · Rent", status: "Overdue · 2 days", does: "", facts: [["Due", "Jan 5"]], text: "" });
  assert.deepEqual(cardFace({ ...base, whose: "House", more: "long text" }), { area: "House", status: "due 2027-01-05", does: "old line", facts: [], text: "long text" });
});
test("only known https addresses become links", () => {
  assert.ok(phoneLink("https://app.asana.com/0/0/1/f") && phoneLink("https://claude.ai/code/session_x"));
  for (const u of ["http://claude.ai/code/x", "https://claude.ai.evil.example/code/x", "javascript:alert(1)", "/local"]) assert.ok(!phoneLink(u), u);
});

test("what he put off lists a card and its row once, soonest first", () => {
  const s = { today: { counts: { overdue: 0, upcoming: 0, active: 0 }, top: [], outstanding: [], later: [{ id: "r1", title: "Row", until: "2026-10-30" }, { id: "r2", title: "Same", until: "2026-10-29" }] },
    needs: { available: true, later: [{ id: "c2", row: "r2", title: "Same", until: "2026-10-29" }] } };
  assert.deepEqual(putOff(s).map((x) => x.id), ["c2", "r1"]);
  assert.deepEqual(putOff({ today: { ...s.today, later: undefined } }), []);
});

test("a tap stays off the screen until Bench has had a full pass", () => {
  assert.equal(settled(t0, new Date(t0 + 10 * 60000).toISOString()), false);
  assert.equal(settled(t0, new Date(t0 + 20 * 60000).toISOString()), true);
});

const need = (id: string, x: object = {}) => ({ id, kind: "bench_item", title: id, context: "", since: "", due: "", group: "life", ...x });
const ev = (id: string, days: number) => ({ id, title: id, domain: "house", due: `2026-11-${20 + days}`, days, bucket: "" });

test("Today shows five and says how many more, and how many of those are due", () => {
  const items = ["a", "b", "c", "d", "e", "f"].map((k) => need(k)).concat([need("g", { due_now: true, open_project: "Shed" }), need("u", { group: "upkeep" })]);
  const today = { counts: { overdue: 0, upcoming: 0, active: 0 }, top: [ev("later", 4), ev("row-a", 2)], outstanding: [ev("late", -1)] };
  const s = { today, needs: { available: true, items: items.map((c) => (c.id === "a" ? { ...c, row: "row-a" } : c)) } };
  const p = planToday(s);
  assert.deepEqual(p.now.map((c) => c.id), ["a", "b", "c", "d", "e"]);
  assert.deepEqual([p.rest.map((c) => c.id), p.projects.map((g) => g.title), p.rows.map((e) => e.id), p.upkeep.length], [["f"], ["Shed"], ["late", "later"], 1]);
  assert.deepEqual([p.more, p.dueNow], [5, 2]);
  const after = planToday(s, (c) => c.id === "a", (e) => e.id === "late");      // finished one: the next moves up, its row does not come back
  assert.deepEqual([after.now.map((c) => c.id), after.rows.map((e) => e.id)], [["b", "c", "d", "e", "f"], ["later"]]);
});

test("rows due now fill free places; an old snapshot still reads", () => {
  const today = { counts: { overdue: 1, upcoming: 0, active: 2 }, top: [ev("soon", 2)], outstanding: [ev("late", -1)] };
  assert.deepEqual(planToday({ today, needs: { available: true, items: [need("a")] } }).nowRows.map((e) => e.id), ["late"]);
  assert.deepEqual([planToday({ today }).nowRows.length, planToday({ today }).more], [1, 1]);
});

test("documents: the list Bench sends, or an older snapshot's desk PDFs", () => {
  const act = (id: string, kind: string, pdf: boolean) => ({ id, kind, pdf, title: `Doc ${id} (PDF)` }) as unknown as DeskAction;
  const actions = { available: true, items: [act("a", "pdf", true), act("b", "pdf", false), act("c", "task", false)] };
  assert.deepEqual(twmDocs({ actions }).map((d) => [d.id, d.title]), [["a", "Doc a"]]);
  const items = [{ id: "z", title: "Plan", date: "2026-12-24", group: "COO", size: 1 }];
  assert.deepEqual(twmDocs({ actions, documents: { available: true, items } }), items);
  assert.equal(twmDocs({}).length, 0);
  assert.equal(dayLabel("2026-12-24"), "Dec 24");
  assert.equal(dayLabel("Fri 23:00"), "");
});
