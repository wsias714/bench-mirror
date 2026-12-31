import type { TwmBrief } from "./twm.ts";
/* The snapshot Bench writes (src/mirror.py, schema 1) and the pure helpers the UI uses.
   Kept free of browser imports so it runs under `node --test`. */
export interface Ev { id: string; title: string; domain: string; due: string; days: number | null; bucket: string; notes?: number; noted?: string; note_list?: { at: string; by: string; text: string }[]; respaced_from?: string; /** Bench can complete it (a registry row or an Asana task). */ done?: boolean; /** The last day Later may hide it until; absent when it is due now. */ later_max?: string }
/** A row he put off, and the day it comes back. */
export interface PutOff { id: string; title: string; until: string; /** The Today or Week row about the same task. */ row?: string }
export interface Card { id: string; kind: string; title: string; domain: string; outcome: string; created: string; will?: string }
export interface Thread { title: string; project: string; status: string; needs_you: boolean; area?: string }
/** A thread the keep-moving pass started: a fixed state word and the date it was set; no thread text. */
export interface PassRow { title: string; state: string; since: string; moved_on: boolean }
/** The briefing's numbered "Needs your OK" list: plain title, what it changes, the Chief of Staff's verdict word. Read-only. */
export interface HkItem { n: number; title: string; change: string; verdict: string }
export interface Housekeeping { day: string; items: HkItem[]; more: number; stale: number; fixed: number }
export interface HistoryRow { ts: string; ok: boolean | null; moved: number | null; plan_only: boolean; ended: string; mins: number | null; calls: number | null; cost: number | null }
export interface DeliveryRow { c0: string; c1: string; c2?: string; c3?: string; status: string; status_text: string }
export interface Delivery {
  out_of_date?: string;
  available: boolean; updated?: string; summary?: string;
  next14?: DeliveryRow[]; milestones?: DeliveryRow[]; asks?: DeliveryRow[];
  roadblocks?: { n: number; title: string; lines: { depth: number; text: string }[] }[];
}
export interface TlBullet { depth: number; text: string }
export interface TlRow { c0: string; c1: string; c2: string; c3: string; status: string; status_text: string }
export interface Timeline12 {
  available: boolean; status?: string; status_note?: string; goal?: string[]; goal_items?: TlBullet[]; tracks?: TlBullet[];
  sprints?: { title: string; end: string; rows: TlRow[]; notes: string[] }[]; current?: number;
  months23?: TlRow[]; quarters?: { title: string; items: TlBullet[] }[]; critical?: TlBullet[];
}
export interface DeskQuestion { id: string; section: string; text: string; why: string; lean: string; options: string[]; answer: { choice: string; note: string } | null }
export interface TwmOrder {
  id: string; agent: "cto" | "cio" | "cmo" | "coo"; agent_label: string; text: string; about: string; created: string;
  status: "waiting" | "running" | "done" | "not_done"; when: string; summary: string; report: string; files: string[]; reason: string; editable: boolean;
}
export interface Desk { available: boolean; id?: string; kind?: string; title?: string; intro?: string; due?: string; questions?: DeskQuestion[] }
export interface BoardBlock { goal: string; done: string; status: string; status_text: string }
export interface BoardSeg { start: string; end: string; blocks: Record<string, BoardBlock | string | string[]> }
export interface Board {
  available: boolean; today?: string; lanes?: string[];
  strip?: {
    decisions: { queue: number; desk: number; total: number };
    sprint: { n: number; day: number; of: number; goals: { lane: string; status: string }[] } | null;
    milestone: { name: string; date: string; days: number; wade: boolean } | null;
    health: { last: string; ended: string; nights: number; of: number; days: { date: string; state: string; ended: string }[] };
  };
  sprints?: (BoardSeg & { n: number; current: boolean })[];
  months?: (BoardSeg & { label: string })[];
  quarters?: (BoardSeg & { title: string })[];
  milestones?: { date: string; name: string; wade: boolean; status: string; source: "delivery" | "timeline" }[];
  stages?: { stage: string; window: string; status: string }[];
}
export interface Feedback { id: string; file: string; where: string; item: string; text: string; status: "open" | "answered"; answered: string; answer: string }
export interface Surfaces { available: boolean; night?: string; ok?: boolean; surfaces?: { surface: string; ok: boolean; why: string }[] }
export interface DeskAction { id: string; kind: "decision" | "checkin" | "pdf" | "link" | "task"; title: string; context?: string; action: string; due: string; qid: string; set: string; status: string; waiting_days: number; nudge: boolean; pdf: boolean; /** Asks for a choice: a bare Done is refused. */ pick?: boolean; /** Only says what something is: no button. */ info?: boolean }
export interface DeskActions { available: boolean; generated?: string; waiting?: number; hidden_private?: number; items?: DeskAction[] }
/** A TWM PDF whose copy sits in the app folder's desk/ (Bench 2026-12-25). No file name or path. */
export interface TwmDoc { id: string; title: string; date: string; group: string; size: number }
export interface TwmDocs { available: boolean; items?: TwmDoc[]; held?: { title: string; why: string }[] }
/** The Documents list, newest first. A snapshot from before 2026-12-25 has only the desk list's PDFs. */
export function twmDocs(t: Pick<Twm, "documents" | "actions">): TwmDoc[] {
  if (t.documents?.available) return t.documents.items ?? [];
  return (t.actions?.items ?? []).filter((a) => a.kind === "pdf" && a.pdf)
    .map((a) => ({ id: a.id, title: a.title.replace(/\s*\(PDF\)$/, ""), date: "", group: "", size: 0 }));
}
/** "Dec 24" for an ISO date; "" when there is none. */
export function dayLabel(iso: string): string {
  const d = new Date(`${iso}T12:00:00`);
  return Number.isNaN(d.getTime()) ? "" : d.toLocaleDateString("en-US", { month: "short", day: "numeric" });
}
export interface Twm {
  actions?: DeskActions; documents?: TwmDocs;
  board?: Board; feedback?: Feedback[]; surfaces?: Surfaces;
  available: boolean; as_of?: string; running?: boolean; paused?: boolean;
  failures?: { consecutive: number | null; stop_after: number | null }; builds?: boolean; model?: string;
  last_run?: { ts: string; ok: boolean | null; moved?: number | null; ended: string }; next_run?: string;
  night?: { level: string; line: string };
  digest?: { title: string; health: string; moved: string[]; by_role?: Record<string, string[]>; next?: string[]; notices?: string[] };
  weekly_verdict?: string;
  plan?: { updated: string; goal: string; standing: string[] };
  history?: HistoryRow[];
  health?: {
    green: boolean | null; tier: string; head: string; at: string; first_failure: string;
    checks: { id: string; status: string }[]; phase: { current: number | null; total: number | null; pct: number | null; title: string };
    probes_red: number; probes_total: number | null; pivots: number | null; unmerged: { headline: string; date: string }[];
  };
  delivery?: Delivery;
  timeline?: Timeline12;
  decisions_waiting?: { id: string; q: string; due: string; class?: string; default?: string; answer?: string; body?: string[]; meaning?: string }[];
  desk?: Desk;
  /** His orders for tonight and what came of them (Bench src/twm_orders.py). */
  orders?: { agents: { id: string; label: string }[]; orders: TwmOrder[] };
  decisions_recent?: { id: string; status: string; q: string; body?: string[]; answer?: string; meaning?: string }[];
  decisions_council?: string[];
  /** What waits on him and what last night did (Bench src/twm_brief.py, 2026-12-29). */
  brief?: TwmBrief;
}
export interface HsSubject { subject: string; logged: number; scheduled: number; target: number; expected: number }
export interface HsDay { date: string; weekday: string; total: number; confirmed: number; pending: number; minutes: number; work_sample: boolean }
export interface HsRecord { date: string; type: string; program: string; subjects: string[]; minutes: number; status: string; work_sample: boolean; has_file: boolean; future: boolean; text: string }
/** A work sample's number and subject: the same tag on the sample list and on its activity log row. */
export interface SampleRef { n: number; kind: string; subject: string }
/** Minutes per subject for each learning period of the year, with the steady-pace target to date. */
export interface LpYear { subjects: string[]; target: number[]; periods: { lp: string; to_date: boolean; minutes: number[] }[] }
export interface LpStudent {
  year?: LpYear | null;
  label: string; activities: number; days: number; minutes: number; samples_on_file: number; samples_required: number;
  subjects: { subject: string; minutes: number; target: number; required: boolean }[];
  classes: { name: string; schedule: string; sessions: number; minutes: number }[];
  samples: { date: string; subjects: string[]; activity: string; ref?: SampleRef }[];
  log: { date: string; activity: string; subjects: string[]; minutes: number; refs?: SampleRef[] }[];
}
export interface LpReport { lp: { id: string; label: string; start: string; end: string; total_days: number }; through: string; students: LpStudent[] }
export interface LpSubmit {
  lp: string; ready: boolean; plan_hash: string;
  mapping_count?: number;
  last?: { outcome: string; at: string; placed: number; who: string; reason: string[] } | null;
  candidates: { key: string; date: string; subject: string; picked: boolean; complete: boolean; pickable: boolean; reason: string; flag?: string }[];
  checks: { label: string; ok: boolean }[];
  files: { samples: number; reports: number; already_there: number };
}
/** Unmatched worksheets and the entries each could map to (Bench src/hs_attach.py): opaque ids, no file or child names. */
export interface HsAttachEntry { id: string; date: string; type: string; program: string; minutes: number; text: string; worksheet: boolean }
export interface HsAttach { items: { id: string; subject: string; date: string; entries: HsAttachEntry[] }[]; more: number }
/** One book or movie that has (or is about to have) a worksheet. Bench's registry (config/homeschool_media.json); read-only here. */
export interface HsMediaItem { kind: "book" | "movie"; title: string; creator: string; date: string; note: string }
/** The school year (Bench src/school_view.py): periods with each child's samples and report, dated events, logged days,
    classes and documents. A document is on the phone (app folder school/<id>.pdf) when `here`; else `url` opens Drive. */
export interface SchoolSample { subject: string; date: string; where: "sent" | "ready"; doc: string; problem: string }
export interface SchoolKid {
  name: string; missing: string[]; minutes: number; days: number; entries: number;
  subjects: { subject: string; minutes: number; target: number }[];
  samples: SchoolSample[]; report: { date: string; where: "sent" | "ready"; doc: string } | null;
}
export interface SchoolPeriod {
  id: string; label: string; start: string; end: string; state: "sent" | "now" | "open" | "next" | "later";
  school_days: number; school_days_left: number; due: string; need: number;
  meeting: { date: string; time: string } | null; folder_url: string; log_url: string; kids: SchoolKid[];
}
export interface SchoolEvent { date: string; end: string; kind: "period" | "due" | "meeting" | "off" | "note" | "trip" | "class"; title: string }
export interface SchoolItem { title: string; minutes: number; subjects: string[]; who: string; sample: boolean; state: "booked" | "check" | "done" }
export interface SchoolDoc {
  id: string; kind: "sample" | "report" | "school" | "school_folder"; lp: string; child: string; subject: string;
  date: string; title: string; url: string; here: boolean;
}
export interface SchoolYear {
  today: string; phase: { kind: string; label: string; until: string };
  periods: SchoolPeriod[]; events: SchoolEvent[]; days: Record<string, { sample: boolean; items: SchoolItem[] }>;
  classes: { name: string; day: string; time: string; next: string; last: string; left: number }[];
  docs: SchoolDoc[]; worksheets?: { child: string; url: string; files: number }[]; upload_url: string; problems: string[];
}
export interface Homeschool {
  available: boolean;
  school?: SchoolYear | null;
  media?: HsMediaItem[] | null;
  attach?: HsAttach | null;
  lp?: { label: string; start: string; end: string; elapsed_days: number; total_days: number } | null;
  lp_subjects?: HsSubject[];
  work_samples?: { required: number; have: number; by_subject: { subject: string; n: number }[] };
  drive?: { files: number; linked: number; unmatched: number; undated: number; listing_age_min: number | null; by_subject: { subject: string; files: number; unmatched: number }[] } | null;
  week?: { start: string; end: string; pct: number; pending: number; subjects: HsSubject[]; days: HsDay[] };
  lp_report?: LpReport | null;
  submit?: LpSubmit | null;
  records?: { total: number; rows: HsRecord[] } | null;
  sync?: { last_ingest_at: string | null; last_attempt_at: string | null; added: number; ok: boolean; skipped: string | null };
}
/** State of everything (Bench `state`): one row per domain plus System. `next.title` is null for a withheld domain. Read-only. */
export type StateColor = "red" | "amber" | "green" | "grey";
export interface StateRow {
  key: string; label: string; color: StateColor; why: string;
  next: { title: string | null; due: string; days: number | null } | null;
  overdue: number; in_window: number; ready_for_you: number; to_confirm: number;
  last_touched: string | null; data_as_of: string | null;
}
export interface StateView {
  available: boolean; generated_at?: string; rows?: StateRow[];
  system?: { color: StateColor; why: string; checks: { name: string; ok: boolean; detail: string }[] };
}
/** What waits on Wade (Bench src/needs.py): the same list the 06:00 email and `cos needs` show. Read-only. */
export interface NeedCard {
  id: string; kind: string; title: string; context: string; since: string; due: string; more?: string; tab?: string; group?: string;
  /** The card's shape (Bench 2026-12-24): area and status, what it does or asks, what follows; then what Details opens. */
  area?: string; status?: string; does?: string; then?: string; facts?: [string, string][]; doc?: { title: string; text: string };
  links?: { label: string; url: string }[]; withheld?: boolean; /** The kind "Don't show these" switches off. */ mute?: string;
  notes?: number; noted?: string; note_list?: { at: string; by: string; text: string; status?: string }[];
  /** The checklist's buttons (Bench src/needs_act.py). */
  actions?: NeedAction[];
  /** The card's version (a short hash); sent back with a choice so a changed card is not acted on blindly. */
  fp?: string;
  /** Chosen days ago but still listed (stuck), or a last try that did not go through. */
  decided?: { at: string; label: string }; last_try?: { at: string; label: string; message: string };
  /** Private placeholder (Bench 2026-11-19): its text stays at the desk. held_back names the buttons not offered here,
      lock says why. */
  private?: boolean; held_back?: string[]; lock?: string;
  /** A project page's steps for Wade, one line each (Bench 2026-11-19 evening: the card names every step). */
  steps?: string[];
  /** The card's tag in Wade's words ("Task", "Thread", "Task + Thread" for one matter merged from several sources) and
      whose matter it is ("AWT · rental", "Personal · home"); both from Bench's fixed word lists (Bench 11-20). */
  label?: string; whose?: string;
  /** The broad open project this card is a step of ("Garage remodel"); a title from Bench's fixed list (Bench 11-30). */
  open_project?: string;
  /** The last day Later may hide it until, and the Today or Week row about the same task (Bench 2026-12-25). */
  later_max?: string; row?: string; /** Due today or overdue, by Bench's clock. */ due_now?: boolean;
}
/** "answer" (a TWM interview card, Bench 2026-11-20) sends the typed text as the answer, so it needs the box filled. */
export type NeedDo = "approve" | "deny" | "answer";
export interface NeedAction { do: NeedDo; label: string }
/** One of Wade's recent choices, from either screen, and whether it applied. */
export interface Decision { title: string; label: string; by: string; at: string; ok: boolean; message: string }
/** What the nightly loop did with his notes (Bench loop wave L3): Closed, Moved, Recorded, Passed on, Asked you. Read-only. */
/** What is about to slip (Bench loop wave L4): a fixed phrase, the item's title and its due date. Read-only. */
export interface Ahead { why: string; title: string; when: string }
export interface Handled { what: string; title: string; at: string; undone: boolean; id: string }
export interface Needs { available: boolean; generated?: string; count?: number; private?: number; private_shown?: number; more?: number; unreadable?: number; items?: NeedCard[]; /** TWM's weekly-interview cards, shown on the TWM tab (Bench 2026-11-21: one TWM card in Today). */ twm_items?: NeedCard[]; by_tab?: Record<string, number>; /** Kinds he switched off with "Don't show these". */ muted?: { id: string; label: string; count: number }[]; decided?: Decision[]; handled?: Handled[]; ahead?: Ahead[]; later?: PutOff[]; /** What stayed below Wade: one line of counts (Bench decision levels, 11-24 and 11-29). */ levels_digest?: string;
  /** Cards that stay on the desktop only (NCPT patient data; Bench 2026-11-19 evening): a count, never a card. */
  desk_only?: number }
/** How many things Today shows before it folds the rest. */
export const NOW_SHOWN = 5;
export interface TodayPlan { now: NeedCard[]; nowRows: Ev[]; rest: NeedCard[]; projects: { title: string; steps: NeedCard[] }[]; rows: Ev[]; upkeep: NeedCard[]; more: number; dueNow: number }
/** Today in two parts (Wade 12-25): the first five cards in Bench's own order (by date and urgency), then everything else, counted,
    with how many of those are due today or overdue. A task with a card is not listed again as a row; rows due now fill free places. */
export function planToday(s: Pick<Snapshot, "today" | "needs">, goneCard: (c: NeedCard) => boolean = () => false, goneRow: (e: Ev) => boolean = () => false): TodayPlan {
  const all = s.needs?.available ? s.needs.items ?? [] : [];
  const { life, projects: groups, upkeep } = splitNeeds({ available: true, items: all.filter((c) => !goneCard(c)) });
  const mine = all.filter((c) => c.group !== "upkeep" && !goneCard(c));
  const now = mine.slice(0, NOW_SHOWN), kept = new Set(now.map((c) => c.id));
  const carded = new Set(all.map((c) => c.row).filter(Boolean));
  const late = (e: Ev) => e.days !== null && e.days <= 0;
  const rows = [...s.today.top, ...s.today.outstanding].filter((e) => !carded.has(e.id) && !goneRow(e)).sort((a, b) => a.due.localeCompare(b.due));
  const nowRows = rows.filter(late).slice(0, NOW_SHOWN - now.length), left = rows.filter((e) => !nowRows.includes(e));
  const rest = life.filter((c) => !kept.has(c.id));
  const projects = groups.map((g) => ({ ...g, steps: g.steps.filter((c) => !kept.has(c.id)) })).filter((g) => g.steps.length);
  const folded = [...rest, ...projects.flatMap((g) => g.steps), ...upkeep];
  return { now, nowRows, rest, projects, rows: left, upkeep, more: folded.length + left.length, dueNow: folded.filter((c) => c.due_now).length + left.filter(late).length };
}
/** His items first; the system's own upkeep collapsed below. Finished threads are not
    cards (Bench levels wave 2, 2026-11-29): the digest line under the list counts them. */
export function splitNeeds(n: Needs): { life: NeedCard[]; projects: { title: string; steps: NeedCard[] }[]; upkeep: NeedCard[] } {
  const items = n.items ?? [];
  const mine = items.filter((c) => c.group !== "upkeep");
  const titles = [...new Set(mine.map((c) => c.open_project).filter((t): t is string => !!t))];
  return {
    life: mine.filter((c) => !c.open_project),
    projects: titles.map((title) => ({ title, steps: mine.filter((c) => c.open_project === title) })),
    upkeep: items.filter((c) => c.group === "upkeep"),
  };
}
/** Tab-bar badge from the one Needs list (Bench REVIEW-nav proposal 1): Today counts every card, other tabs the cards
 * acted on there. An older snapshot without by_tab keeps the old Threads badge. */
export function tabBadge(s: Pick<Snapshot, "threads" | "needs"> | null, tab: string): number {
  if (!s) return 0;
  const by = s.needs?.available ? s.needs.by_tab : undefined;
  if (by) return by[tab] ?? 0;
  return tab === "threads" ? s.threads?.needs_you ?? 0 : 0;
}
export const NEED_LABEL: Record<string, string> = {
  thread_waiting: "Thread", project_ask: "Project step", close_pending: "Done, not closed", twm_decision: "TWM decision", twm_desk: "TWM desk", twm_interview: "TWM interview", twm_summary: "TWM",
  housekeeping_ok: "Housekeeping OK", approved_stuck: "Approved, not applied", feedback_go: "Feedback: your call",
  feedback_ship: "Feedback: ship?", deck: "Deck card", feedback_route: "Feedback route",
  mail: "Email", job_failed: "Job not working", luna_finding: "Code review finding",
  bench_item: "Task", registry_held: "Held change", your_words: "Your note", rent_missed: "Rent",
};
/** The chip on a card: Bench's own tag, else the kind's word, never a raw kind name (Wade 11-20 saw "bench_item"). */
export function needChip(c: Pick<NeedCard, "kind" | "label">): string {
  return c.label || NEED_LABEL[c.kind] || "Item";
}
/** What the card shows. A snapshot from before 2026-12-24 has no shape: its tag, dates, context and long text stand in. */
export function cardFace(c: NeedCard, now = Date.now()): { area: string; status: string; does: string; facts: [string, string][]; text: string } {
  const old = !c.status;
  return {
    area: c.area || c.whose || needChip(c),
    status: c.status || [c.due ? `due ${c.due}` : "", waitingLabel(c.since, now)].filter(Boolean).join(" · "),
    does: old ? c.context : c.does ?? "", facts: c.facts ?? [], text: old ? c.more ?? "" : "",
  };
}
/** Only addresses that open on a phone and belong to him or to a sign-in page Bench names. */
export function phoneLink(url: string): boolean {
  return /^https:\/\/(claude\.ai\/(code|artifact)\/|app\.asana\.com\/|mail\.google\.com\/|github\.com\/|my\.tiller\.com|www\.zillow\.com\/|www\.amazon\.com\/)/.test(url);
}
/** The card's age from its since date (Bench E1: every card shows its age): "new today", "since yesterday",
    "waiting 10d"; "" for an unreadable date. */
export function waitingLabel(since: string, now = Date.now()): string {
  const t = Date.parse(`${since.slice(0, 10)}T00:00`); // his midnight: a bare date parses as UTC, a day off from 4 pm
  if (!/^\d{4}-\d\d-\d\d/.test(since) || Number.isNaN(t)) return ""; // "2026-11" + T00:00 parses as the 1st
  const d = Math.floor((now - t) / 86400000);
  return d > 1 ? `waiting ${d}d` : d === 1 ? "since yesterday" : "new today";
}
/** One line per recent choice: "Build it · Garden idea · applied" or "... · did not apply: reason". */
export function decisionLine(d: Decision): string {
  return `${d.label} · ${d.title} · ${d.ok ? "applied" : `did not apply: ${d.message}`}`;
}
/** One line per item about to slip: "Due soon, nothing moving it · Renew permit · 11-24". */
export function aheadLine(a: Ahead): string {
  return `${a.why} · ${a.title}${a.when ? ` · ${a.when.slice(5)}` : ""}`;
}
/** One line per thing the loop did overnight: "Closed · Property Tax Installment 1", "· undone" when he reversed it. */
export function handledLine(h: Handled): string {
  return `${h.what} · ${h.title}${h.undone ? " · undone" : ""}`;
}
/** Everything he put off, soonest back first; a card and its row are one task. */
export function putOff(s: Pick<Snapshot, "today" | "needs">): PutOff[] {
  const cards = s.needs?.later ?? [], rows = new Set(cards.map((c) => c.row));
  return [...cards, ...(s.today.later ?? []).filter((r) => !rows.has(r.id))].sort((a, b) => a.until.localeCompare(b.until));
}

/** Has Bench had a full pass since this tap? Until then what he finished or put off stays off the screen; after it, a row that is
    still listed was refused or is waiting, so it shows again. */
export const PASS_MS = 17 * 60000;
export const settled = (tapped: number, generatedAt: string): boolean => Date.parse(generatedAt) > tapped + PASS_MS;

export interface Snapshot {
  schema: number; generated_at: string; stale_after_min: number; read_only: boolean;
  today: { counts: { overdue: number; upcoming: number; active: number }; top: Ev[]; outstanding: Ev[]; more?: number; hidden?: number; later?: PutOff[] };
  deck: Card[]; week: Ev[]; twm: Twm; homeschool?: Homeschool; state?: StateView;
  threads: { as_of: string; error: string; needs_you: number; items: Thread[]; areas?: { name: string; quiet: string[]; projects?: { key: string; label?: string; next: string; stale: boolean; items?: { text: string; yours: boolean }[] }[] }[]; pass?: PassRow[]; housekeeping?: Housekeeping | null };
  needs?: Needs;
  app_links?: { name: string; url: string }[];       // his apps' addresses (Bench src/app_links.py)
  your_feedback?: { available: boolean; items?: { app: string; text: string; state: string; sent: string }[]; hidden?: number };
  inbox: { dir: string; accepts: string[]; applied: string[]; waiting?: { key: string; why: string }[]; refused?: { key: string; why: string; at: string }[] };
}

export const SUPPORTED_SCHEMA = 1;

/** Parse and check a snapshot. Throws a readable error rather than rendering a half-shape. */
export function parseSnapshot(text: string): Snapshot {
  const s = JSON.parse(text) as Partial<Snapshot>;
  if (!s || typeof s !== "object" || typeof s.schema !== "number") throw new Error("snapshot.json has no schema field");
  if (s.schema > SUPPORTED_SCHEMA) throw new Error(`snapshot schema ${s.schema} is newer than this app (${SUPPORTED_SCHEMA}); reload to update`);
  if (!s.today || !s.deck || !s.week || !s.twm || !s.threads) throw new Error("snapshot.json is missing a section");
  return s as Snapshot;
}

/** Minutes since the snapshot was generated (null when the stamp is unreadable). */
export function ageMinutes(s: Pick<Snapshot, "generated_at">, now = Date.now()): number | null {
  const t = Date.parse(s.generated_at);
  return Number.isNaN(t) ? null : Math.max(0, Math.round((now - t) / 60000));
}

export function isStale(s: Pick<Snapshot, "generated_at" | "stale_after_min">, now = Date.now()): boolean {
  const a = ageMinutes(s, now);
  return a === null || a > (s.stale_after_min || 45);
}

export function agoLabel(min: number | null): string {
  if (min === null) return "unknown";
  if (min < 1) return "just now";
  if (min < 60) return `${min}m ago`;
  if (min < 60 * 24) return `${Math.round(min / 60)}h ago`;
  return `${Math.round(min / 1440)}d ago`;
}

/** A stamp Bench wrote (often UTC) as this phone's clock reads it: "HH:MM", "" when unreadable. */
export function localTime(iso: string): string {
  const d = new Date(iso);
  return !iso || Number.isNaN(d.getTime()) ? "" : `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
}

export function dueLabel(days: number | null): string {
  if (days === null) return "";
  if (days < 0) return `${-days}d overdue`;
  if (days === 0) return "today";
  return days === 1 ? "tomorrow" : `in ${days}d`;
}

/** How old the State screen's data may get before it is shown with a warning (Bench's rule: 2 hours). */
export const STATE_WARN_MIN = 120;

/** "as of HH:MM" (local time) for the State screen, and whether it is old enough to warn. Unreadable stamp: warn. */
export function stateAsOf(s: Pick<Snapshot, "generated_at"> & { state?: { generated_at?: string } }, now = Date.now()): { label: string; warn: boolean } {
  const t = Date.parse(s.state?.generated_at || s.generated_at);
  if (Number.isNaN(t)) return { label: "as of unknown time", warn: true };
  return { label: `as of ${localTime(new Date(t).toISOString())}`, warn: Math.max(0, Math.round((now - t) / 60000)) > STATE_WARN_MIN };
}

/** "3d overdue" / "in 12d" for a State row's next deadline. */
export const stateDue = (days: number | null): string => dueLabel(days);

/** What the header pill says: off / syncing / live / stale / offline cache. */
export function pill(o: { connected: boolean; loading: boolean; error: string; snap: Snapshot | null; fromCache: boolean }, now = Date.now()): { kind: "off" | "syncing" | "ok" | "stale" | "offline" | "error"; text: string } {
  if (!o.connected) return { kind: "off", text: "Not connected" };
  if (o.loading && !o.snap) return { kind: "syncing", text: "Loading…" };
  if (o.snap) {
    const a = agoLabel(ageMinutes(o.snap, now));
    if (o.fromCache) return { kind: "offline", text: `Offline copy · ${a}` };
    return isStale(o.snap, now) ? { kind: "stale", text: `Stale · ${a}` } : { kind: "ok", text: `Updated ${a}` };
  }
  return { kind: "error", text: o.error || "No snapshot yet" };
}
