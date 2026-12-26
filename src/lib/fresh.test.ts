import { test } from "node:test";
import assert from "node:assert/strict";
import { freshOnFail } from "./fresh.ts";

test("a missing file reloads once; a second failure inside a minute is shown", async () => {
  let at: string | null = null, reloads = 0;
  const env = { now: () => 100_000, get: () => at, set: (v: string) => { at = v; }, reload: () => { reloads += 1; } };
  const gone = () => Promise.reject(new Error("Importing a module script failed."));
  void freshOnFail(gone, env);
  await new Promise((r) => setImmediate(r));
  assert.equal(reloads, 1);
  await assert.rejects(freshOnFail(gone, env), /module script/);
  assert.equal(reloads, 1);
});
