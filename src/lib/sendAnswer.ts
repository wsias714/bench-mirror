import { describeError, dropboxRemote, isAuthError, isConnected, isScopeError } from "./dropbox.ts";
import { sendToInbox } from "./inbox.ts";
import type { Payload } from "./inbox.ts";
import { createOutbox } from "./outbox.ts";

const KEY = "bm-outbox";
const why = (e: unknown): string => {
  if (isScopeError(e)) return "This Dropbox login is read-only. Open Settings, sign out, and connect again to allow answers.";
  if (isAuthError(e)) return "Dropbox login expired. Open Settings and reconnect.";
  return describeError(e);
};

/** Every tap goes through here (lib/outbox.ts): held a few seconds with an Undo, then one new file under inbox/. */
export const outbox = createOutbox({
  load: () => { try { return localStorage.getItem(KEY); } catch { return null; } },
  save: (t) => localStorage.setItem(KEY, t),
  upload: async (p) => { await sendToInbox(dropboxRemote(), p); },
  explain: why,
});

/** Hand over one tap. "" once it is held; a message when it can't be sent from this device at all. */
export async function sendAnswer(p: Payload): Promise<string> {
  if (!isConnected()) return "Connect Dropbox in Settings first.";
  outbox.hold(p);
  return "";
}

/** Send what is waiting when the app is hidden, comes back online, or opens again. */
export function startOutbox(): void {
  document.addEventListener("visibilitychange", () => { if (document.visibilityState === "hidden") void outbox.flush(true); else void outbox.retry(); });
  window.addEventListener("pagehide", () => void outbox.flush(true));
  window.addEventListener("online", () => void outbox.retry());
  outbox.resume();
}
