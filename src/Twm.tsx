import { useState } from "react";
import Comment, { FEEDBACK_FILES, FeedbackCtx } from "./Comment.tsx";
import TwmBoard from "./TwmBoard.tsx";
import Documents from "./Documents.tsx";
import Fold from "./Fold.tsx";
import ForYou from "./TwmYou.tsx";
import { OrderList } from "./Orders.tsx";
import TwmStatus, { lastNight, whatNext } from "./TwmStatus.tsx";
import { useSent } from "./Answer.tsx";
import type { Sender } from "./Answer.tsx";
import { pendingSummary } from "./lib/status.ts";
import { sentKey } from "./lib/inbox.ts";
import { basicBrief, longDay } from "./lib/twm.ts";
import type { Delivery, DeliveryRow, NeedCard, TlBullet, Timeline12, Twm } from "./lib/snapshot.ts";

const List = ({ items }: { items?: string[] }) => (items?.length ? <ul className="twm-list">{items.map((x, i) => <li key={i}>{x}</li>)}</ul> : null);

const STATUS_CLASS: Record<string, string> = { done: "ok", "on track": "ok", "at risk": "warn", late: "bad", blocked: "bad", "not started": "dim" };
const Pill = ({ r }: { r: DeliveryRow }) => (r.status
  ? <><span className={`chip ${STATUS_CLASS[r.status] ?? "dim"}`}>{r.status}</span>{r.status_text.toLowerCase() !== r.status ? <span className="meta"> {r.status_text}</span> : null}</>
  : r.status_text ? <span className="meta">{r.status_text}</span> : null);

const Rows = ({ rows, cols, where }: { rows?: DeliveryRow[]; cols: string[]; where?: string }) => (
  <>{rows?.map((r, i) => (
    <div className="card" key={i}>
      <div className="t">{r.c0}</div>
      <div>{r.c1}</div>
      {cols[2] && r.c2 && <div className="meta">{cols[2]}: {r.c2}</div>}
      {cols[3] && r.c3 && <div className="meta">{cols[3]}: {r.c3}</div>}
      <div><Pill r={r} /></div>
      {where && <Comment file={FEEDBACK_FILES.delivery} where={where} item={r.c1} />}
    </div>))}</>
);

/** ops/DELIVERY.md from the COO: the next 14 days, milestones, roadblocks and Wade's asks. */
function DeliveryView({ d }: { d?: Delivery }) {
  if (!d?.available) return null;
  return (
    <>
      {d.updated && <div className="meta">{d.updated}</div>}
      {d.out_of_date && <div className="card need"><b>Out of date:</b> {d.out_of_date}</div>}
      {d.summary && <p>{d.summary}</p>}
      <div className="eyebrow">Next 14 days</div>
      <Rows rows={d.next14} cols={["When", "Deliverable", "Owner", "You see it in"]} where="Next 14 days" />
      <details className="more"><summary>Milestones ({d.milestones?.length ?? 0})</summary>
        <Rows rows={d.milestones} cols={["Date", "Milestone", "Done means"]} where="Milestones" /></details>
      <details className="more"><summary>Roadblocks ({d.roadblocks?.length ?? 0})</summary>
        {d.roadblocks?.map((r) => (
          <div className="card" key={r.n}>
            <div className="t">{r.n}. {r.title}</div>
            {r.lines.map((l, i) => <div className="meta" key={i} style={{ marginLeft: l.depth * 10 }}>{l.text}</div>)}
          </div>))}</details>
      <details className="more"><summary>Your asks ({d.asks?.length ?? 0})</summary>
        <Rows rows={d.asks} cols={["Ask", "Asked", "Answered by", "Target"]} /></details>
    </>
  );
}

const Bullets = ({ items }: { items?: TlBullet[] }) => (
  <>{items?.map((l, i) => <div className="meta" key={i} style={{ marginLeft: l.depth * 10 }}>{l.depth === 0 ? "• " : "– "}{l.text}</div>)}</>
);

/** ops/TIMELINE.md from the COO: the current sprint first, then the later sprints, months 2-3, the quarters and the critical path. */
function TimelineView({ t }: { t?: Timeline12 }) {
  if (!t?.available) return null;
  const sprints = t.sprints ?? [];
  const sprint = (sp: (typeof sprints)[number]) => (
    <>{sp.rows.map((r, i) => (
      <div className="card" key={i}>
        <div className="t">{r.c0}</div>
        <div>{r.c1}</div>
        {r.c2 && <div className="meta">Done means: {r.c2}</div>}
        <div><Pill r={r} /></div>
        <Comment file={FEEDBACK_FILES.timeline} where={`Sprint ${/Sprint\s+(\d+)/.exec(sp.title)?.[1] ?? "?"} > ${r.c0.replace(/[*`_]/g, "").trim()}`} item={r.c1} />
      </div>))}
      {sp.notes.map((n, i) => <div className="meta" key={i}>{n}</div>)}</>
  );
  const cur = sprints[t.current ?? 0];
  return (
    <>
      <div className="eyebrow">12-month timeline</div>
      <div className="meta"><span className={`chip ${t.status === "PROPOSED" ? "warn" : "ok"}`}>{t.status || "status unknown"}</span> {t.status_note}</div>
      {t.goal?.map((g, i) => <p key={i}>{g}</p>)}
      {cur && <><div className="eyebrow">Current sprint · {cur.title}</div>{sprint(cur)}</>}
      {sprints.filter((_, i) => i !== (t.current ?? 0)).map((sp) => <details className="more" key={sp.title}><summary>{sp.title}</summary>{sprint(sp)}</details>)}
      <details className="more"><summary>Months 2–3</summary>
        {t.months23?.map((r, i) => (
          <div className="card" key={i}>
            <div className="t">{r.c0}</div>
            <div className="meta">Software: {r.c1}</div><div className="meta">Business: {r.c2}</div><div className="meta">Client acquisition: {r.c3}</div>
          </div>))}</details>
      <details className="more"><summary>Months 4–12 ({t.quarters?.length ?? 0} quarters)</summary>
        {t.quarters?.map((q) => <div className="card" key={q.title}><div className="t">{q.title}</div><Bullets items={q.items} /></div>)}</details>
      <details className="more"><summary>Critical path</summary><div className="card"><Bullets items={t.critical} /></div></details>
      <div className="meta">✋ marks a step only you can take.</div>
    </>
  );
}

type View = "you" | "status" | "plan" | "docs";
const VIEWS: [View, string][] = [["you", "For you"], ["status", "Status"], ["plan", "Plan"], ["docs", "Documents"]];

/** The TWM tab, four views: what waits on him, how things stand, the plan, and every document. */
export default function TwmView({ t, send, can, needs, now, applied = [] }: { t: Twm; send: Sender; can: boolean; needs: NeedCard[]; now: number; applied?: string[] }) {
  const { at } = useSent();
  const [view, setView] = useState<View>("you");
  if (!t.available) return <div className="empty">TWM data isn't available.</div>;
  const b = t.brief ?? basicBrief(t, needs);      // without Bench's list (an older copy), everything can still be answered
  const bad = ["failed", "stopped", "missed"].includes(t.night?.level ?? "");
  const keys = b.items.map((i) => (i.t === "desk" ? sentKey("d", i.set ?? "", i.id) : i.t === "decision" ? sentKey("q", i.id)
    : i.t === "task" ? sentKey("p", `act:${i.id}`) : sentKey("d", "act", i.id)));
  const held = pendingSummary(keys.map((k) => [k, at(k)]));
  const night = lastNight(t, b), last = b.nights.at(-1);
  const go = (v: View) => { setView(v); window.scrollTo(0, 0); };
  return (
    <FeedbackCtx.Provider value={{ items: t.feedback ?? [], send, can }}>
      <div className="sc tw">
        <div className="sc-views" role="group" aria-label="TWM views">
          {VIEWS.map(([k, label]) => <button key={k} className={view === k ? "on" : ""} aria-pressed={view === k} onClick={() => go(k)}>{label}</button>)}
        </div>
        {bad && view === "you" && <p className="err">{t.night?.line}</p>}
        {t.paused && !bad && <p className="err">TWM is paused. It won't run until you resume it on the desktop.</p>}
        {held.n ? <div className="state banner tone-sent"><b>⏳ {held.n} answer{held.n === 1 ? "" : "s"} sent, not accepted yet.</b> {held.running
          ? "TWM is running; your computer takes them when that run ends." : "Your computer checks every 15 minutes."}</div> : null}
        {view === "you" ? <>
          <OrderList orders={t.orders?.orders} applied={applied} send={send} />
          <ForYou t={t} items={b.items} needs={needs} send={send} can={can} now={now} />
          {last ? <button className="card sc-tap tw-status" onClick={() => go("status")}>
            <span className="sc-what2"><span className="t"><i className={`sdot ${night.tone}`} />Last night, {longDay(last.date)}</span><span className="meta">{night.say}. {whatNext(t)}</span></span></button> : null}
          {b.reading ? <><div className="sc-row-h"><h2>To read</h2><span className="meta">no reply needed</span></div>
            <div className="folds"><button className="sc-link" onClick={() => go("docs")}><span className="sc-what2"><span>{b.reading} paper{b.reading === 1 ? "" : "s"} from TWM</span>
              <span className="meta">Nothing happens if you skip them.</span></span></button></div></> : null}
        </> : null}
        {view === "status" ? <TwmStatus t={t} b={b} /> : null}
        {view === "plan" ? <>
          <TwmBoard b={t.board} surfaces={t.surfaces} />
          {t.plan && <div className="card">
            {t.plan.goal && <div>{t.plan.goal}</div>}
            <div className="meta"><b>Where things stand</b> {t.plan.updated}</div>
            <List items={t.plan.standing} />
          </div>}
          <div className="folds">
            {t.timeline?.available ? <Fold title="12-month timeline"><TimelineView t={t.timeline} /></Fold> : null}
            {t.delivery?.available && <Fold title="Delivery plan"><DeliveryView d={t.delivery} /></Fold>}
            {t.decisions_recent?.length ? <Fold title="Recently settled" right={String(t.decisions_recent.length)}>
              {t.decisions_recent.slice().reverse().map((q) => (
                <div className="card" key={q.id}>
                  <div className="t">{q.id}, {q.status}</div>
                  <div className="meta">{q.q}</div>
                  {q.body?.length ? <div className="meta">{q.body.map((x, i) => <div key={i}>{x}</div>)}</div> : null}
                  {q.answer ? <div className="meta"><b>Your answer:</b> {q.answer}</div> : null}
                  {q.meaning ? <div className="meta"><i>{q.meaning}</i></div> : null}
                </div>))}</Fold> : null}
          </div>
        </> : null}
        {view === "docs" ? <Documents t={t} send={send} can={can} /> : null}
      </div>
    </FeedbackCtx.Provider>
  );
}
