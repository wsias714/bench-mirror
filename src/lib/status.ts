/* What a card he answered is doing now, and how old an unanswered one is (Wade 2026-12-25: "make it much more clear what was
   already accepted ... what is addressed vs not yet or what is getting very stale or behind"). Sent = it left this phone;
   accepted = Bench has written it where it is read; not taken = Bench refused it. */
export interface InboxMarks { waiting?: { key: string; why: string }[]; refused?: { key: string; why: string; at: string }[] }
export type Tone = "" | "done" | "sent" | "bad" | "late" | "soon";
export interface Mark { tone: Tone; tag: string; line: string }

const NONE: Mark = { tone: "", tag: "", line: "" };
let marks: InboxMarks = {};
export const setInboxMarks = (m?: InboxMarks) => { marks = m ?? {}; };
const held = (key: string) => marks.waiting?.find((w) => w.key === key);
const refusal = (key: string) => marks.refused?.find((r) => r.key === key);

/** Sent and not yet accepted: Bench says it holds it, or this phone sent it and nothing has refused it since. */
export function isPending(key: string, sentAt: number): boolean {
  if (held(key)) return true;
  if (!sentAt) return false;
  const r = refusal(key);
  return !r || Date.parse(r.at) < sentAt - 60_000;
}

const dayNo = (y: number, m: number, d: number) => Math.round(Date.UTC(y, m, d) / 86_400_000);
const daysFromNow = (iso: string | undefined, now: number): number | null => {
  const x = /^(\d{4})-(\d\d)-(\d\d)/.exec(iso ?? "");
  if (!x) return null;
  const t = new Date(now);
  return dayNo(+x[1], +x[2] - 1, +x[3]) - dayNo(t.getFullYear(), t.getMonth(), t.getDate());
};

/** Unanswered: late, due today, or listed for a week or more. */
export function ageMark(due: string | undefined, since: string | undefined, now = Date.now()): Mark {
  const d = daysFromNow(due, now), s = daysFromNow(since, now);
  if (d !== null && d < 0) return { tone: "late", tag: `${-d}d late`, line: "" };
  if (d === 0) return { tone: "soon", tag: "Due today", line: "" };
  if (s !== null && s <= -7) return { tone: "soon", tag: `Waiting ${-s}d`, line: "" };
  return NONE;
}

/** The desk set says its deadline as "Fri 23:00": mark its open questions on that day. */
export function deskDue(due: string | undefined, now = Date.now()): Mark {
  const x = /^(Sun|Mon|Tue|Wed|Thu|Fri|Sat) (\d\d):(\d\d)$/.exec(due ?? "");
  if (!x || ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"][new Date(now).getDay()] !== x[1]) return NONE;
  const h = +x[2];
  return { tone: "soon", tag: `Due ${h % 12 || 12}${x[3] === "00" ? "" : `:${x[3]}`} ${h < 12 ? "AM" : "PM"}`, line: "" };
}

export const ACCEPTED = "Accepted. TWM uses it at the next 11 PM run.";

/** The mark for one answerable card. `age` is what it shows while it is still his to answer. */
export function stateMark(key: string, answered: boolean, sentAt: number, age: Mark = NONE): Mark {
  if (answered) return { tone: "done", tag: "✓ Accepted", line: ACCEPTED };
  if (isPending(key, sentAt)) {
    return { tone: "sent", tag: "⏳ Sent", line: held(key)?.why === "twm_running"
      ? "Sent, not accepted yet. TWM is running, so your computer takes it when that run ends. Nothing more for you to do."
      : "Sent, not accepted yet. Your computer checks every 15 minutes. Nothing more for you to do." };
  }
  const r = refusal(key);
  if (r) return { tone: "bad", tag: "Not taken", line: r.why === "closed" ? "Not taken: it was already answered or closed." : "Not taken. Check it and send it again." };
  return age;
}

/** How many answers among these cards are sent and not yet accepted, and whether a TWM run is why. */
export function pendingSummary(cards: [string, number][]): { n: number; running: boolean } {
  const p = cards.filter(([k, at]) => isPending(k, at));
  return { n: p.length, running: p.some(([k]) => held(k)?.why === "twm_running") };
}
