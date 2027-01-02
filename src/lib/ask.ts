/* Ask on a card, and the Source view (Bench src/ask.py, src/card_source.py). Two small files Bench writes beside the snapshot, read only
   when needed: ask/threads.json (every conversation of the last two weeks) and source/<card id>.json (what is behind one card).
   Pure helpers, so they run under node. */

export const THREADS_PATH = "/ask/threads.json";
export const sourcePath = (card: string) => `/source/${card}.json`;

export type AskDo = "ask" | "thread";
export interface Turn { id: string; do: AskDo; at: string; state: "waiting" | "answered" | "refused" | "failed" | "started"; q: string; a?: string; why?: string; link?: string }
export type Threads = Record<string, Turn[]>;
/** Sent from this phone and not in threads.json yet. */
export interface Pending { id: string; card: string; do: AskDo; q: string; at: string }

export interface SourceSection { kind: "record" | "email" | "file" | "rows"; title: string; from: string; date: string; text: string }
export interface Figure { kind: "amount" | "date"; text: string; found: { section: number; quote: string; hit: string; exact: boolean }[] }
export interface Source { title: string; at: string; sections: SourceSection[]; figures: Figure[]; left_out: number; unread: string[]; no_mail: boolean }

const obj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === "object" && !Array.isArray(v);

/** {} for anything that is not a threads file: a broken or missing one never breaks a card. */
export function parseThreads(text: string): Threads {
  try {
    const d: unknown = JSON.parse(text);
    if (!obj(d) || d.v !== 1 || !obj(d.cards)) return {};
    return Object.fromEntries(Object.entries(d.cards).filter(([, v]) => Array.isArray(v))) as Threads;
  } catch { return {}; }
}

export function parseSource(text: string): Source | null {
  try {
    const d: unknown = JSON.parse(text);
    if (!obj(d) || d.v !== 1 || !Array.isArray(d.sections)) return null;
    return { left_out: 0, unread: [], no_mail: false, title: "", at: "", ...d, figures: Array.isArray(d.figures) ? d.figures : [] } as unknown as Source;
  } catch { return null; }
}

const PENDING_MS = 24 * 3600 * 1000;
/** Drops what Bench has picked up, and anything a day old. */
export const prunePending = (p: Pending[], t: Threads, now = Date.now()): Pending[] => {
  const have = new Set(Object.values(t).flat().map((x) => x.id));
  return p.filter((x) => !have.has(x.id) && now - Date.parse(x.at) < PENDING_MS);
};

/** One card's conversation: Bench's copy, then what was just sent. */
export const turnsOf = (card: string, t: Threads, p: Pending[]): Turn[] =>
  [...(t[card] ?? []), ...prunePending(p, t).filter((x) => x.card === card).map((x) => ({ id: x.id, do: x.do, at: x.at, state: "waiting" as const, q: x.q }))];

/** "Send to thread" is offered after a second answered question, and not once a thread exists (same rule as ask.offer_thread on the server). */
export const offerThread = (turns: Turn[]): boolean =>
  turns.filter((t) => t.do === "ask" && t.state === "answered" && !!t.a).length >= 2 && !turns.some((t) => t.do === "thread");

export const anyWaiting = (t: Threads, p: Pending[]): boolean => prunePending(p, t).length > 0 || Object.values(t).flat().some((x) => x.state === "waiting");

/** Bench answers from 03:15 to 22:45 on its own clock (Pacific), wherever the phone is. */
export function answersNow(now = new Date()): boolean {
  const [h, m] = new Intl.DateTimeFormat("en-GB", { timeZone: "America/Los_Angeles", hour: "2-digit", minute: "2-digit", hour12: false }).format(now).split(":").map(Number);
  const t = h * 60 + m;
  return t >= 195 && t < 1365;
}

/** The line under a question that has no answer (yet). */
export function turnLine(t: Turn, now = new Date()): string {
  if (t.state !== "waiting") return t.why ?? "";
  if (t.why) return t.why;
  if (!answersNow(now)) return t.do === "ask" ? "Answered after 3:15 tomorrow morning." : "Starts after 3:15 tomorrow morning.";
  return t.do === "ask" ? "Answer on its way, usually within 5 minutes." : "Starting a thread, usually within 5 minutes.";
}

/** Text cut around the figure he tapped, so it can be marked. */
export function split(text: string, hit: string): [string, string, string] {
  const i = hit ? text.indexOf(hit) : -1;
  return i < 0 ? [text, "", ""] : [text.slice(0, i), hit, text.slice(i + hit.length)];
}
