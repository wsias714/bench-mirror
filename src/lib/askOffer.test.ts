import { test } from "node:test";
import assert from "node:assert/strict";
import { offerThread } from "./ask.ts";
import type { Turn } from "./ask.ts";

const ans = (id: string): Turn => ({ id, do: "ask", at: "2027-01-02T10:00:00Z", state: "answered", q: "Q", a: "A" });

test("send to thread is offered only after a second answered question, and not once a thread exists", () => {
  assert.equal(offerThread([]), false);
  assert.equal(offerThread([ans("1")]), false);
  assert.equal(offerThread([ans("1"), { ...ans("2"), a: "" }]), false);
  assert.equal(offerThread([ans("1"), ans("2")]), true);
  assert.equal(offerThread([ans("1"), ans("2"), { ...ans("3"), do: "thread", state: "started" }]), false);
});
