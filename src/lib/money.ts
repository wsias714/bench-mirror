/* Loads money.json from the Dropbox app folder (same login and cache pattern as the snapshot) and sends plan
   edits as one inbox file (kind money_plan). No offline queue: a failed send says so and keeps the edit here. */
import { describeError, dropboxRemote, isAuthError, isConnected, isScopeError } from "./dropbox.ts";
import { moneyPlan, sendToInbox } from "./inbox.ts";
import type { MoneyFile, PlanState } from "./moneyTypes.ts";

export const MONEY_PATH = "/money.json";
const CACHE = "bm-money";
const DRAFT = "bm-money-draft";
const SENT = "bm-money-sent";
/** Every local key this module writes, so sign-out can erase them. */
export const MONEY_KEYS = [CACHE, DRAFT, SENT];

const lsGet = (k: string) => { try { return window.localStorage.getItem(k); } catch { return null; } };
const lsPut = (k: string, v: string | null) => {
  try { if (v == null) window.localStorage.removeItem(k); else window.localStorage.setItem(k, v); } catch { /* cache only */ }
};

export type Parsed = { ok: true; file: MoneyFile } | { ok: false; error: string };
export function parseMoney(text: string): Parsed {
  let raw: unknown;
  try { raw = JSON.parse(text); } catch { return { ok: false, error: "money.json could not be read." }; }
  const f = raw as Partial<MoneyFile> | null;
  if (!f || typeof f !== "object") return { ok: false, error: "money.json could not be read." };
  if (f.v !== 1) return { ok: false, error: "This Money file is newer than the app. Update the app (close and reopen it) to see it." };
  if (!f.plan || !f.forecast || !f.year) return { ok: false, error: "money.json is missing parts; Bench will rebuild it." };
  return { ok: true, file: f as MoneyFile };
}

export interface Loaded { file: MoneyFile | null; offline: boolean; error: string }

export function cachedMoney(): Loaded {
  const t = lsGet(CACHE);
  const p = t ? parseMoney(t) : null;
  return { file: p?.ok ? p.file : null, offline: true, error: p && !p.ok ? p.error : "" };
}

export async function loadMoney(): Promise<Loaded> {
  const cached = cachedMoney();
  if (!isConnected()) return { ...cached, error: cached.error || "Open Settings to connect Dropbox." };
  try {
    const f = await dropboxRemote().read(MONEY_PATH);
    if (!f) return { ...cached, error: "No money.json yet. Bench writes it on its next tick." };
    const p = parseMoney(f.text);
    if (!p.ok) return { ...cached, error: p.error };
    lsPut(CACHE, f.text);
    return { file: p.file, offline: false, error: "" };
  } catch (e) {
    return { ...cached, error: isAuthError(e) ? "Dropbox login expired. Open Settings and reconnect." : describeError(e) };
  }
}

// ---- plan edits: held here until sent ----
export interface Draft { base: number; state: PlanState }
export const loadDraft = (): Draft | null => {
  try { const d = JSON.parse(lsGet(DRAFT) ?? "null") as Draft | null; return d && d.state ? d : null; } catch { return null; }
};
export const saveDraft = (d: Draft | null) => lsPut(DRAFT, d ? JSON.stringify(d) : null);

export interface SentMark { base: number; at: number }
export const lastSent = (): SentMark | null => {
  try { return JSON.parse(lsGet(SENT) ?? "null") as SentMark | null; } catch { return null; }
};
export const clearSent = () => lsPut(SENT, null);

/** Writes the plan to the inbox. Resolves to "" on success, else the reason (never a silent Sent). */
export async function savePlan(state: PlanState, baseVersion: number): Promise<string> {
  try {
    await sendToInbox(dropboxRemote(), moneyPlan(state, baseVersion));
    lsPut(SENT, JSON.stringify({ base: baseVersion, at: Date.now() } satisfies SentMark));
    return "";
  } catch (e) {
    if (isScopeError(e)) return "This Dropbox login is read-only. Open Settings, sign out, and connect again to allow edits.";
    if (isAuthError(e)) return "Dropbox login expired. Open Settings and reconnect.";
    return `Not sent: ${describeError(e)}`;
  }
}

export const SENT_NOTE = "Sent, applied on the next Bench tick (up to 15 minutes).";
/** After a send: applied once the file's plan version moved past the base; refused if it hasn't after 20 minutes. */
export function sendStatus(sent: SentMark | null, file: MoneyFile | null, now = Date.now()): "none" | "waiting" | "applied" | "refused" {
  if (!sent || !file) return "none";
  if (file.plan.version > sent.base) return "applied";
  return now - sent.at > 20 * 60000 ? "refused" : "waiting";
}
