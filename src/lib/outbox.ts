/* Every tap waits here for a few seconds before it is uploaded, so it can be taken back. What waits is kept in
   localStorage the moment it is tapped: closing the app never loses it (it goes out as the app is hidden, or at the next
   open). Storage, clock, timer and upload are passed in, so this runs under node. */
import type { Payload } from "./inbox.ts";

export const HOLD_MS = 6000;

/** One tap on its way out. `marks` and `drafts` are what the screen changed because of it, so Undo can put them back. */
export interface Held { p: Payload; at: number; marks: string[]; drafts: [string, string][]; err?: string; sending?: boolean }

export interface Deps {
  load: () => string | null;
  save: (text: string) => void;
  upload: (p: Payload) => Promise<void>;
  explain: (e: unknown) => string;
  now?: () => number;
  later?: (fn: () => void, ms: number) => void;
}

/** The file is already there: an earlier try got through and only its answer was lost. */
const alreadyThere = (e: unknown) => /conflict/i.test(String((e as { error?: { error_summary?: string } })?.error?.error_summary ?? e));

/** What a tap is about. Taps on one thing must reach Bench in the order they were made: a change or "take back" that
    lands before its add is refused, and "bring back" before its "later" leaves the row put off. */
const target = (p: Payload): string => {
  const x = p as { of?: string; row?: string; card?: string; qid?: string; lp?: string };
  return x.of || x.row || x.card || x.qid || x.lp || p.id;
};

export function createOutbox(d: Deps) {
  const now = d.now ?? Date.now;
  const later = d.later ?? ((fn, ms) => { setTimeout(fn, ms); });
  let held: Held[] = [];
  try { held = (JSON.parse(d.load() || "[]") as Held[]).filter((h) => h?.p?.id).map((h) => ({ ...h, sending: false })); } catch { held = []; }
  let latest = "";                       // the tap whose screen changes (marks, cleared drafts) are being made right now
  let running: Promise<void> | null = null;
  const subs = new Set<(undone?: Held) => void>();
  const changed = (undone?: Held) => {
    try { d.save(JSON.stringify(held.map(({ sending: _, ...h }) => h))); } catch { /* storage full or off: it still goes out from memory */ }
    subs.forEach((f) => f(undone));
  };
  const due = (h: Held, all: boolean) => all || h.at + HOLD_MS <= now();

  /** Due, not failed, and nothing older about the same thing still waiting. */
  const next = (all: boolean) => held.find((x, i) => due(x, all) && !x.err && !held.slice(0, i).some((o) => target(o.p) === target(x.p)));

  async function pass(all: boolean): Promise<void> {
    for (let h = next(all); h; h = next(all)) {
      const one = h;
      one.sending = true;
      changed();
      try {
        await d.upload(one.p);
        held = held.filter((x) => x !== one);
      } catch (e) {
        if (alreadyThere(e)) held = held.filter((x) => x !== one);
        else { one.err = d.explain(e); one.sending = false; }
      }
      changed();
    }
  }
  /** Send what has waited long enough, oldest first; `all` sends everything now (the app is being hidden or closed). */
  async function flush(all = false): Promise<void> {
    while (running) await running;
    running = pass(all).finally(() => { running = null; });
    return running;
  }

  return {
    list: () => held,
    subscribe: (f: (undone?: Held) => void) => { subs.add(f); return () => { subs.delete(f); }; },
    hold(p: Payload): void {
      held.forEach((h) => { if (target(h.p) === target(p)) h.err = undefined; });   // try the older one first
      held = [...held, { p, at: now(), marks: [], drafts: [] }];
      latest = p.id;
      later(() => { if (latest === p.id) latest = ""; }, 0);
      later(() => void flush(), HOLD_MS + 50);
      changed();
    },
    /** Called by the screen as it marks a card sent, or clears a box, for the tap just held. */
    noteMark(key: string): void { const h = held.find((x) => x.p.id === latest); if (h) { h.marks.push(key); changed(); } },
    noteDraft(key: string, raw: string | null): void { const h = held.find((x) => x.p.id === latest); if (h && raw !== null) { h.drafts.push([key, raw]); changed(); } },
    /** Take one back. False when it is already on its way. */
    undo(id: string): boolean {
      const h = held.find((x) => x.p.id === id);
      if (!h || h.sending) return false;
      held = held.filter((x) => x !== h);
      changed(h);
      return true;
    },
    /** Forget this device: nothing left here to send or to save. */
    clear(): void { held = []; changed(); },
    /** Try the ones that failed again. */
    retry(): Promise<void> { held.forEach((h) => { h.err = undefined; }); return flush(); },
    flush,
    /** At the start: what an earlier visit left behind goes out once its few seconds are over. */
    resume(): void {
      held.forEach((h) => { h.err = undefined; });
      const wait = Math.max(0, ...held.map((h) => h.at + HOLD_MS - now()));
      if (held.length) { void flush(); if (wait) later(() => void flush(), Math.min(wait, HOLD_MS) + 50); }
    },
  };
}

const LABEL: Partial<Record<string, string>> = {
  row_done: "Done", ask: "Question", thread_start: "Thread", item_note: "Comment", twm_feedback: "Comment", twm_queue: "Answer", twm_desk: "Answers", lp_pick: "Pick", lp_submit: "Submission", hs_attach: "Match",
};
const DO: Record<string, string> = { approve: "Choice", deny: "Choice", answer: "Answer", mute: "Hidden", unmute: "Shown again" };
/** A word or two for the Undo line. */
export function heldLabel(p: Payload): string {
  if (p.kind === "row_later") return p.until ? `Later, ${p.until.slice(5).replace("-", "/")}` : "Back on the list";
  if (p.kind === "quick_add") return p.undo ? "New task taken back" : p.of ? "Change" : "New task";
  if (p.kind === "need_act") return DO[p.action] ?? "Choice";
  return LABEL[p.kind] ?? "Sent";
}
