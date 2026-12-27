import { test } from "node:test";
import assert from "node:assert/strict";
import { HOLD_MS, createOutbox, heldLabel } from "./outbox.ts";
import { itemNote, quickAdd, quickUndo, rowDone, rowLater } from "./inbox.ts";
import type { Payload } from "./inbox.ts";

const at = new Date("2026-10-28T20:00:00Z");
const A = rowDone("aaaaaaaaaa", at, "11111111-2222-3333-4444-555555555555");
const B = rowLater("bbbbbbbbbb", "2026-10-31", at, "22222222-2222-3333-4444-555555555555");

function rig(upload: (p: Payload) => Promise<void> = async () => {}, stored: { text: string | null } = { text: null }) {
  let t = 1000;
  const timers: [number, () => void][] = [], sent: string[] = [];
  const box = createOutbox({
    load: () => stored.text, save: (x) => { stored.text = x; }, explain: (e) => String((e as Error).message),
    upload: async (p) => { await upload(p); sent.push(p.id); }, now: () => t, later: (fn, ms) => { timers.push([t + ms, fn]); },
  });
  const go = async (ms: number) => {
    t += ms;
    for (const x of timers.splice(0)) if (x[0] <= t) x[1](); else timers.push(x);
    await new Promise((r) => setTimeout(r, 5));
  };
  return { box, sent, stored, go };
}

test("a tap is held, then uploaded once", async () => {
  const r = rig();
  r.box.hold(A);
  await r.go(HOLD_MS - 1000);
  assert.deepEqual(r.sent, []);
  await r.go(1100);
  assert.deepEqual(r.sent, [A.id]);
  assert.deepEqual(r.box.list(), []);
  await r.go(60000);
  assert.equal(r.sent.length, 1);
});

test("Undo takes back the tap, its mark and the cleared draft, and nothing is uploaded", async () => {
  const r = rig();
  let back: unknown;
  r.box.subscribe((h) => { if (h) back = [h.marks, h.drafts]; });
  r.box.hold(A);
  r.box.noteMark("d:row:aaaaaaaaaa");
  r.box.noteDraft("bm-draft:x", "\"typed\"");
  await r.go(10);
  r.box.noteMark("someone-else");                       // a later mark belongs to no tap
  assert.equal(r.box.undo(A.id), true);
  assert.deepEqual(back, [["d:row:aaaaaaaaaa"], [["bm-draft:x", "\"typed\""]]]);
  await r.go(HOLD_MS + 100);
  assert.deepEqual(r.sent, []);
});

test("closing the app during the hold does not lose the tap", async () => {
  const stored = { text: null as string | null };
  rig(undefined, stored).box.hold(A);                    // the app dies here: no timer ever runs
  const next = rig(undefined, stored);
  assert.equal(next.box.list().length, 1);
  await next.go(HOLD_MS);
  next.box.resume();
  await next.go(1);
  assert.deepEqual(next.sent, [A.id]);
  assert.equal(stored.text, "[]");
});

test("hiding the app sends everything at once, in the order tapped", async () => {
  const r = rig();
  r.box.hold(A);
  r.box.hold(B);
  await r.box.flush(true);
  assert.deepEqual(r.sent, [A.id, B.id]);
});

test("a failed upload stays, says why, and goes out on retry", async () => {
  let ok = false;
  const r = rig(async () => { if (!ok) throw new Error("offline"); });
  r.box.hold(A);
  await r.go(HOLD_MS + 100);
  assert.equal(r.box.list()[0].err, "offline");
  ok = true;
  await r.box.retry();
  assert.deepEqual(r.sent, [A.id]);
});

test("a file that is already there counts as sent", async () => {
  const r = rig(async () => { throw { error: { error_summary: "path/conflict/file/.." } }; });
  r.box.hold(A);
  await r.go(HOLD_MS + 100);
  assert.deepEqual(r.box.list(), []);
});

test("the Undo line names the tap; a kind it does not know still reads", () => {
  assert.equal(heldLabel(A), "Done");
  assert.equal(heldLabel(B), "Later, 10/31");
  assert.equal(heldLabel(itemNote("abcdef0123", "x")), "Comment");
  assert.equal(heldLabel({ kind: "something_new" } as unknown as Payload), "Sent");
});

test("a take-back never reaches Bench before the add it takes back", async () => {
  let fail = true;
  const r = rig(async (p) => { if (fail && p.kind === "quick_add" && !p.undo) throw new Error("no signal"); });
  const add = quickAdd("made-up task", "", "", at, "33333333-2222-3333-4444-555555555555");
  r.box.hold(add);
  await r.go(HOLD_MS + 100);
  r.box.hold(B);                       // something else is not held up
  await r.go(HOLD_MS + 100);
  assert.deepEqual(r.sent, [B.id]);
  fail = false;
  const undo = quickUndo(add.id, at, "44444444-2222-3333-4444-555555555555");
  r.box.hold(undo);
  await r.go(HOLD_MS + 100);
  assert.deepEqual(r.sent, [B.id, add.id, undo.id]);
});
