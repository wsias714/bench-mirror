import { test } from "node:test";
import assert from "node:assert/strict";
import { answersNow, anyWaiting, parseSource, parseThreads, split, turnLine, turnsOf } from "./ask.ts";
import type { Pending, Turn } from "./ask.ts";
import { askCard, startThread } from "./inbox.ts";

const now = new Date("2026-10-28T20:00:00Z");
const ID = "11111111-2222-3333-4444-555555555555";
const sent: Pending = { id: ID, card: "aaaaaaaaaa", do: "ask", q: "When was it paid?", at: new Date().toISOString() };
const file = (turns: Partial<Turn>[]) => JSON.stringify({ v: 1, cards: { aaaaaaaaaa: turns } });

test("ask and thread_start carry exactly the fields Bench's schema accepts", () => {
  assert.deepEqual(askCard("aaaaaaaaaa", " Why? ", now, ID), { v: 1, id: ID, created: "2026-10-28T20:00:00.000Z", kind: "ask", card: "aaaaaaaaaa", text: "Why?" });
  assert.deepEqual(startThread("aaaaaaaaaa", "", now, ID), { v: 1, id: ID, created: "2026-10-28T20:00:00.000Z", kind: "thread_start", card: "aaaaaaaaaa", text: "" });
});

test("a question shows at once, and is replaced by Bench's copy when that arrives", () => {
  assert.deepEqual(turnsOf("aaaaaaaaaa", {}, [sent]).map((t) => [t.q, t.state]), [["When was it paid?", "waiting"]]);
  assert.deepEqual(turnsOf("bbbbbbbbbb", {}, [sent]), []);
  const t = parseThreads(file([{ id: ID, do: "ask", at: sent.at, state: "answered", q: "When was it paid?", a: "Dec 1." }]));
  assert.deepEqual(turnsOf("aaaaaaaaaa", t, [sent]).map((x) => x.a), ["Dec 1."]);
  assert.equal(anyWaiting(t, [sent]), false);
  assert.equal(anyWaiting({}, [sent]), true);
  assert.equal(anyWaiting({}, [{ ...sent, at: "2026-01-01T00:00:00Z" }]), false);
});

test("the line under a question says why, or when it will be answered", () => {
  const w: Turn = { id: ID, do: "ask", at: sent.at, state: "waiting", q: "x" };
  assert.match(turnLine(w, now), /within 5 minutes/);
  assert.match(turnLine(w, new Date("2026-10-28T07:30:00Z")), /3:15/);          // half past midnight in California
  assert.equal(turnLine({ ...w, state: "refused", why: "Not sent." }, now), "Not sent.");
  assert.equal(answersNow(new Date("2026-10-29T05:50:00Z")), false);            // 22:50
});

test("a broken or newer file is empty, never an error", () => {
  assert.deepEqual(parseThreads("{"), {});
  assert.deepEqual(parseThreads('{"v":2,"cards":{}}'), {});
  assert.equal(parseSource("[]"), null);
  assert.deepEqual(parseSource('{"v":1,"sections":[]}')?.figures, []);
});

test("the tapped figure is marked where it stands", () => {
  assert.deepEqual(split("Paid $12.50 today", "$12.50"), ["Paid ", "$12.50", " today"]);
  assert.deepEqual(split("Nothing", "$1"), ["Nothing", "", ""]);
});
