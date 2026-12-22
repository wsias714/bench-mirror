/* "Log in to Dropbox again" runs the same login as a first connect, over the stored one: it must replace the
   token and leave everything else on the device. Dropbox is mocked; nothing leaves the machine. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import { DropboxAuth } from "dropbox";

// config.ts reads Vite's import.meta.env, which node has not got.
registerHooks({
  load: (url, context, nextLoad) => url.endsWith("/src/config.ts")
    ? { format: "module", shortCircuit: true, source: 'export const DEFAULT_DROPBOX_APP_KEY = "test-key";' }
    : nextLoad(url, context),
});

const store = new Map<string, string>();
Object.assign(globalThis, {
  window: {
    localStorage: {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => void store.set(k, v),
      removeItem: (k: string) => void store.delete(k),
    },
  },
});

const auth = DropboxAuth.prototype as unknown as Record<string, unknown>;
auth.getAuthenticationUrl = async () => "https://example.test/authorize";
auth.getCodeVerifier = () => "verifier-2";
auth.getAccessTokenFromCode = async () => ({ result: { refresh_token: "new-refresh" } });

const { startAuth, finishAuthWithCode, isConnected } = await import("./dropbox.ts");

test("logging in again replaces the token and keeps the cache, drafts and settings", async () => {
  const kept = { "bm-snapshot": "{}", "bm-tab": "week", "bm-money-draft": "d", "bm-money-sent": "s", "bm-dbx-appkey": "test-key" };
  for (const [k, v] of Object.entries(kept)) store.set(k, v);
  store.set("bm-dbx-tokens", JSON.stringify({ refresh: "expired" }));

  await startAuth(true);
  assert.equal(isConnected(), true, "starting a login does not drop the old one");
  await finishAuthWithCode(" pasted-code ");

  assert.deepEqual(JSON.parse(store.get("bm-dbx-tokens")!), { refresh: "new-refresh" });
  for (const [k, v] of Object.entries(kept)) assert.equal(store.get(k), v, k);
  assert.equal(store.has("bm-dbx-verifier"), false);
});
