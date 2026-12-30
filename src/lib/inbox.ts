/* What the phone writes: one new inbox/<uuid>.json per answer. Bench's inbox pass checks it against a
   strict schema (these exact fields) and applies it through its own TWM write functions. Pure helpers,
   so they are testable under node. */
import type { Remote } from "./remote.ts";

/** The only folder the phone ever writes into. */
export const INBOX_DIR = "/inbox";

export type OrderAgent = "cto" | "cio" | "cmo" | "coo";
/** The card an order was sent from, so TWM knows which one he means. */
export interface OrderCard { kind: string; key: string; title: string; detail: string }

export type Payload =
  | { v: 1; id: string; kind: "twm_queue"; created: string; qid: string; answer: string }
  | { v: 1; id: string; kind: "twm_queue"; created: string; qid: string; accept_default: true }
  | { v: 1; id: string; kind: "twm_order_new"; created: string; agent: OrderAgent; text: string; card: OrderCard | null }
  | { v: 1; id: string; kind: "twm_order_edit"; created: string; order: string; agent: OrderAgent; text: string }
  | { v: 1; id: string; kind: "twm_order_delete"; created: string; order: string }
  | { v: 1; id: string; kind: "twm_feedback"; created: string; file: string; where: string; item: string; text: string }
  | { v: 1; id: string; kind: "lp_pick"; created: string; lp: string; key: string; picked: boolean }
  | { v: 1; id: string; kind: "lp_submit"; created: string; lp: string; plan_hash: string }
  | { v: 1; id: string; kind: "hs_attach"; created: string; file: string; entry: string }
  | { v: 1; id: string; kind: "twm_desk"; created: string; set: string; answers: Record<string, { choice: string; note: string }> }
  | { v: 1; id: string; kind: "item_note"; created: string; item: string; text: string }
  | { v: 1; id: string; kind: "ask" | "thread_start"; created: string; card: string; text: string }
  | { v: 1; id: string; kind: "need_act"; created: string; card: string; action: "approve" | "deny" | "answer" | "mute" | "unmute"; note: string; fp: string }
  | { v: 1; id: string; kind: "quick_add"; created: string; text?: string; area?: string; due?: string; of?: string; undo?: true }
  | { v: 1; id: string; kind: "row_done"; created: string; row: string }
  | { v: 1; id: string; kind: "row_later"; created: string; row: string; until: string }
  | { v: 1; id: string; kind: "feedback"; created: string; app: "bench-mirror"; fkind: "bug" | "idea" | "other"; fversion: string; text: string };

const uuid = () => (globalThis.crypto as Crypto).randomUUID();
const head = (now: Date, id: string) => ({ v: 1 as const, id, created: now.toISOString() });

export const orderNew = (agent: OrderAgent, text: string, card: OrderCard | null, now = new Date(), id = uuid()): Payload =>
  ({ ...head(now, id), kind: "twm_order_new", agent, text: text.trim().slice(0, 4000), card });
export const orderChange = (order: string, agent: OrderAgent, text: string, now = new Date(), id = uuid()): Payload =>
  ({ ...head(now, id), kind: "twm_order_edit", order, agent, text: text.trim().slice(0, 4000) });
export const orderUndo = (order: string, now = new Date(), id = uuid()): Payload => ({ ...head(now, id), kind: "twm_order_delete", order });

export const queueAnswer = (qid: string, answer: string, now = new Date(), id = uuid()): Payload =>
  ({ ...head(now, id), kind: "twm_queue", qid, answer: answer.trim() });
export const queueAcceptDefault = (qid: string, now = new Date(), id = uuid()): Payload =>
  ({ ...head(now, id), kind: "twm_queue", qid, accept_default: true });
export const deskAnswers = (set: string, answers: Record<string, { choice: string; note: string }>, now = new Date(), id = uuid()): Payload =>
  ({ ...head(now, id), kind: "twm_desk", set, answers });

export const twmFeedback = (file: string, where: string, item: string, text: string, now = new Date(), id = uuid()): Payload =>
  ({ ...head(now, id), kind: "twm_feedback", file, where, item: item.slice(0, 200), text: text.trim() });

/** Marks one "On your desk" item done: the same Done comment the desktop button files (TWM's COO applies it that night).
    An item that asks for a choice carries it; Bench refuses a bare Done there. */
export const deskDone = (title: string, choice = "", now = new Date(), id = uuid()): Payload =>
  twmFeedback("ops/DELIVERY.md", "On your desk", title, choice.trim() ? `Done. My choice: ${choice.trim()}` : "Done (marked from phone)", now, id);

/** A progress note on one card; `item` is the opaque card id from the snapshot. Bench caps it at 1000 characters. */
export const itemNote = (item: string, text: string, now = new Date(), id = uuid()): Payload =>
  ({ ...head(now, id), kind: "item_note", item, text: text.trim().slice(0, 1000) });

/** A question or an instruction on one card (Bench src/ask.py); the answer comes back in ask/threads.json. */
export const askCard = (card: string, text: string, now = new Date(), id = uuid()): Payload =>
  ({ ...head(now, id), kind: "ask", card, text: text.trim().slice(0, 1000) });
/** "Have a thread do it": Bench starts a thread for the card's item within its own limits, and the card says what happened. */
export const startThread = (card: string, text = "", now = new Date(), id = uuid()): Payload =>
  ({ ...head(now, id), kind: "thread_start", card, text: text.trim().slice(0, 1000) });

/** Wade's checklist (Bench E1): approve or deny one Needs card, with an optional comment. `card` is the opaque card id
    from the snapshot; `fp` is the version of the card this screen showed, so a card that changed since is refused
    with its new text instead of guessed. "mute" hides the card's whole kind and "unmute" brings a hidden kind back. Bench applies it through the same code as the desktop buttons. */
export const needAct = (card: string, action: "approve" | "deny" | "answer" | "mute" | "unmute", note = "", fp = "", now = new Date(), id = uuid()): Payload =>
  ({ ...head(now, id), kind: "need_act", card, action, note: note.trim().slice(0, 1000), fp });

/** Done and Later on any task row. `row` is the opaque id of the row or card; `until` is a day, or "" to bring it back now. */
export const rowDone = (row: string, now = new Date(), id = uuid()): Payload => ({ ...head(now, id), kind: "row_done", row });
export const rowLater = (row: string, until: string, now = new Date(), id = uuid()): Payload => ({ ...head(now, id), kind: "row_later", row, until });

/** The "+" box: one line for Bench to file as a task. "" for the area or the day means read it from the words. */
type Quick = Extract<Payload, { kind: "quick_add" }>;
export const quickAdd = (text: string, area = "", due = "", now = new Date(), id = uuid()): Quick =>
  ({ ...head(now, id), kind: "quick_add", text: text.trim().slice(0, 300), area, due });
/** Fix, or take back, one this phone added; `of` is the id of the file that made it. */
export const quickChange = (of: string, text: string, area: string, due: string, now = new Date(), id = uuid()): Quick =>
  ({ ...head(now, id), kind: "quick_add", of, text: text.trim().slice(0, 300), area, due });
export const quickUndo = (of: string, now = new Date(), id = uuid()): Quick => ({ ...head(now, id), kind: "quick_add", of, undo: true });

export const lpPick = (lp: string, key: string, picked: boolean, now = new Date(), id = uuid()): Payload =>
  ({ ...head(now, id), kind: "lp_pick", lp, key, picked });
/** Map one unmatched worksheet to one entry (Bench feedback 0e82bbd8). Both are the opaque ids the snapshot showed;
    Bench re-derives what it would offer and refuses any pairing that is not in that list. */
export const hsAttach = (file: string, entry: string, now = new Date(), id = uuid()): Payload =>
  ({ ...head(now, id), kind: "hs_attach", file, entry });
export const lpSubmit = (lp: string, plan_hash: string, now = new Date(), id = uuid()): Payload =>
  ({ ...head(now, id), kind: "lp_submit", lp, plan_hash });

/** Create-only upload of one payload. Resolves to the file path it wrote. */
export async function sendToInbox(remote: Remote, p: Payload): Promise<string> {
  const path = `${INBOX_DIR}/${p.id}.json`;
  await remote.create(path, JSON.stringify(p));
  return path;
}

/** "Sent, waiting for Bench": remembered per item for a few hours, so a rejected answer can be tried again. */
export const SENT_TTL_MS = 3 * 3600 * 1000;
export type Sent = Record<string, number>;
export const sentKey = (kind: "q" | "d" | "p" | "s" | "h" | "o", id: string, qid = "") => `${kind}:${id}${qid ? `:${qid}` : ""}`;
export const isWaiting = (sent: Sent, key: string, now = Date.now()) => now - (sent[key] ?? 0) < SENT_TTL_MS;
export const pruneSent = (sent: Sent, now = Date.now()): Sent =>
  Object.fromEntries(Object.entries(sent).filter(([, t]) => now - t < SENT_TTL_MS));
