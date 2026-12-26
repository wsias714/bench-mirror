import { test } from "node:test";
import assert from "node:assert/strict";
import { areaModels } from "./projects.ts";

test("the space with the most on him comes first, his items lead, and a thread sits in its project", () => {
  const out = areaModels([
    { name: "Apps", quiet: ["Scout"], projects: [{ key: "g", label: "Garden", next: "plant", stale: false, items: [{ text: "plant", yours: false }] }] },
    { name: "Money", quiet: [], projects: [{ key: "m", label: "Money", next: "x", stale: false, items: [{ text: "x", yours: false }, { text: "fund", yours: true }] }] },
  ], [{ title: "t", project: "m", status: "done", needs_you: false, area: "Money" }, { title: "u", project: "zz", status: "working", needs_you: false, area: "Money" }]);
  assert.deepEqual(out.map((a) => [a.name, a.open, a.yours, a.foot]), [["Money", 2, 1, "1 on you"], ["Apps", 1, 0, "nothing on you"]]);
  assert.equal(out[0].cards[0].items[0].text, "fund");
  assert.equal(out[0].cards[0].pill, "Your move · 1");
  assert.equal(out[0].cards[0].threads.length, 1);
  assert.equal(out[0].loose[0].title, "u");
});

test("an older snapshot with only next steps still draws", () => {
  const [a] = areaModels([{ name: "A", quiet: [], projects: [{ key: "k", next: "Wade: sign it", stale: true }] }], []);
  assert.deepEqual([a.cards[0].tone, a.cards[0].yours, a.open], ["stale", 1, 1]);
});
