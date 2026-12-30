/* The "+" box (Bench src/quick_add.py). Bench reads the area and the day from the words, and says back in ask/threads.json
   (`added`) what it filed. Pure helpers, so they run under node. */
import type { Payload } from "./inbox.ts";

export const AREAS: [string, string][] = [["house", "House"], ["awt", "AWT"], ["ncpt", "NCPT"], ["nanny", "Nanny"], ["homeschool", "Homeschool"], ["personal", "Personal"], ["admin", "Admin"]];
export const areaName = (k: string) => AREAS.find(([a]) => a === k)?.[1] ?? k;

export interface Added { id: string; at: string; state: "waiting" | "filed" | "undone" | "refused"; title: string; area: string; due: string; guessed: string[]; why: string }
export type QuickPayload = Extract<Payload, { kind: "quick_add" }>;
/** A new task, or one that is changing; `busy` is what Bench has not done yet. */
export interface AddedRow extends Added { busy: "" | "Filing" | "Changing" | "Taking it back" }

/** [] for anything that is not a list of added tasks: an older Bench has none. */
export function parseAdded(text: string): Added[] {
  try {
    const d = (JSON.parse(text) as { added?: unknown }).added;
    return Array.isArray(d) ? (d as Added[]).filter((x) => x && typeof x.id === "string").map((x) => ({ ...x, guessed: x.guessed ?? [], why: x.why ?? "" })) : [];
  } catch { return []; }
}

const HOUR = 3600 * 1000;
const age = (iso: string, now: number) => now - Date.parse(iso);
const done = (p: QuickPayload, have: Added[]): boolean => {
  if (!p.of) return have.some((x) => x.id === p.id);
  const x = have.find((e) => e.id === p.of);
  if (!x) return false;
  return p.undo ? x.state === "undone" : x.area === p.area && x.due === p.due && (!p.text || x.title === p.text);
};
/** Drops what Bench has done. A change it refused shows as it was after an hour; a new task waits as long as Bench would take it. */
export const pruneAdds = (sent: QuickPayload[], have: Added[], now = Date.now()): QuickPayload[] =>
  sent.filter((p) => !done(p, have) && age(p.created, now) < (p.of ? HOUR : 72 * HOUR));

/** Newest first: Bench's list with what this phone just sent on top of it. Taken-back ones are gone. */
export function addedRows(have: Added[], sent: QuickPayload[], now = Date.now()): AddedRow[] {
  const open = pruneAdds(sent, have, now);
  const fresh = open.filter((p) => !p.of).map((p): AddedRow => ({ id: p.id, at: p.created, state: "waiting", title: p.text ?? "", area: p.area ?? "", due: p.due ?? "", guessed: [], why: "", busy: "Filing" }));
  const old = have.filter((x) => x.state !== "undone").map((x): AddedRow => {
    const p = open.filter((q) => q.of === x.id).at(-1);
    return { ...x, ...(p && !p.undo ? { title: p.text || x.title, area: p.area ?? x.area, due: p.due ?? x.due, guessed: [] } : {}), busy: p ? (p.undo ? "Taking it back" : "Changing") : x.state === "waiting" ? "Filing" : "" };
  });
  return [...fresh, ...old].sort((a, b) => Date.parse(b.at) - Date.parse(a.at));
}

/** On Today only what this phone typed, while it is news: not finished, refused, or filed in the last ten minutes. A task
    something else added sits in the lists by its date (Wade 12-30); the "+" box lists the last two days. */
export const isNews = (r: AddedRow, mine: ReadonlySet<string>, now = Date.now()): boolean =>
  mine.has(r.id) && (!!r.busy || age(r.at, now) < (r.state === "refused" ? 24 * HOUR : HOUR / 6));

/** "House · Fri, Jan 1", with what was only a default said. */
export function placeLine(r: Added): string {
  const d = new Date(`${r.due}T12:00:00`);
  const day = r.due && !Number.isNaN(d.getTime()) ? d.toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" }) : "";
  return [r.area && areaName(r.area) + (r.guessed.includes("area") ? " (no area given)" : ""), day && `due ${day}` + (r.guessed.includes("due") ? " (no day given)" : "")].filter(Boolean).join(" · ");
}
