import Comment, { FEEDBACK_FILES, FeedbackCtx } from "./Comment.tsx";
import TwmBoard from "./TwmBoard.tsx";
import OnYourDesk from "./OnYourDesk.tsx";
import Documents from "./Documents.tsx";
import Fold from "./Fold.tsx";
import NeedCardRow from "./NeedCard.tsx";
import { QueueCard, useSent, openDeskQuestions } from "./Answer.tsx";
import { ageMark, pendingSummary, stateMark } from "./lib/status.ts";
import type { Sender } from "./Answer.tsx";
import { sentKey } from "./lib/inbox.ts";
import { dayLabel } from "./lib/snapshot.ts";
import type { Delivery, DeliveryRow, NeedCard, TlBullet, Timeline12, Twm } from "./lib/snapshot.ts";

const when = (ts: string) => {
  const d = new Date(ts.includes("Z") || /[+-]\d\d:\d\d$/.test(ts) ? ts : `${ts}Z`.replace("ZZ", "Z"));
  return Number.isNaN(d.getTime()) ? ts.slice(0, 16) : ts.slice(5, 10).replace("-", "/") + " " + ts.slice(11, 16);
};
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

/** The TWM tab: what needs him, the open questions, every document, then everything else under Status. */
export default function TwmView({ t, send, can, needs: all, now }: { t: Twm; send: Sender; can: boolean; needs: NeedCard[]; now: number }) {
  const { waiting, at } = useSent();
  if (!t.available) return <div className="empty">TWM data isn't available.</div>;
  // While the Sunday long form is open it holds the interview questions, so they are not listed a second time.
  const longForm = !!t.desk?.available && !!t.desk.id?.endsWith("-survey") && openDeskQuestions(t.desk, waiting).length > 0;
  const needs = longForm ? all.filter((c) => c.kind !== "twm_interview") : all;
  const f = t.failures, h = t.health, d = t.digest, lr = t.last_run;
  const bad = ["failed", "stopped", "missed"].includes(t.night?.level ?? "");
  const queue = t.decisions_waiting ?? [], council = t.decisions_council ?? [];
  const sent = (c: NeedCard) => waiting(sentKey("d", "act", c.id));
  const left = needs.filter((c) => !sent(c)).length + queue.filter((q) => !q.answer && !waiting(sentKey("q", q.id))).length + council.length;
  const keys = [
    ...(t.desk?.available ? (t.desk.questions ?? []).filter((q) => !q.answer).map((q) => sentKey("d", t.desk?.id ?? "", q.id)) : []),
    ...queue.filter((q) => !q.answer).map((q) => sentKey("q", q.id)),
    ...needs.map((c) => sentKey("d", "act", c.id)),
  ];
  const held = pendingSummary(keys.map((k) => [k, at(k)]));
  return (
    <FeedbackCtx.Provider value={{ items: t.feedback ?? [], send, can }}>
      {bad && <p className="err">{t.night?.line}</p>}
      {t.paused && !bad && <p className="err">TWM is paused (kill switch on).</p>}
      {held.n ? <div className="state banner tone-sent"><b>⏳ {held.n} answer{held.n === 1 ? "" : "s"} sent, not accepted yet.</b> {held.running
        ? "TWM is running; your computer takes them when that run ends." : "Your computer checks every 15 minutes."}</div> : null}
      <OnYourDesk t={t} send={send} can={can} />

      {needs.length + queue.length + council.length ? <>
        <h2>Open questions ({left})</h2>
        <div className="folds">
          {queue.map((q) => (
            <Fold key={q.id} title={q.q} right={dayLabel(q.due) || q.due} mark={stateMark(sentKey("q", q.id), !!q.answer, at(sentKey("q", q.id)), ageMark(q.due, undefined, now))}>
              <QueueCard q={q} send={send} can={can} />
              <Comment file={FEEDBACK_FILES.delivery} where="On your desk" item={t.actions?.items?.find((a) => a.qid === q.id)?.title ?? q.q} />
            </Fold>))}
          {needs.map((c) => <Fold key={c.id} title={c.title} mark={stateMark(sentKey("d", "act", c.id), false, at(sentKey("d", "act", c.id)), ageMark(c.due, c.since, now))}><NeedCardRow c={c} now={now} send={send} can={can} /></Fold>)}
          {council.map((q, i) => <div className="fold-line" key={i}>{q}</div>)}
        </div></> : null}

      <Documents t={t} send={send} can={can} />

      <h2>Status</h2>
      <div className="folds">
        <Fold title={(!bad && t.night?.line) || "Last night"} right={t.running ? "running" : ""}>
          <div className="card">
            <div className="t">Weekly report: {t.weekly_verdict || "none in the latest digest"}</div>
            <div className="meta">Next run {t.next_run ? t.next_run.replace(/^\w+ \d{4}-/, "").replace(/ P[DS]T/, "").replace(/:00$/, "") : "?"} · {f?.consecutive ?? "?"} of {f?.stop_after ?? "?"} failures before it stops</div>
            {lr && <div className="meta">Last run {when(lr.ts)}: <span className={lr.ok ? "ok" : "bad"}>{lr.ok ? "ok" : "failed"}</span>{lr.moved != null ? `, ${lr.moved} moved` : ""}{lr.ended ? ` · ${lr.ended}` : ""}</div>}
          </div>
          {d?.notices?.map((n, i) => <p key={i} className="bad"><b>{n}</b></p>)}
          <div className="card">
            {d?.by_role && Object.keys(d.by_role).length
              ? Object.entries(d.by_role).map(([role, rows]) => <div key={role}>{role !== "OTHER" && <div className="eyebrow">{role}</div>}<List items={rows} /></div>)
              : <List items={d?.moved} />}
            {!d?.moved?.length && !Object.keys(d?.by_role ?? {}).length && <div className="meta">Nothing moved.</div>}
            {d?.next?.length ? <><div className="eyebrow">Next</div><List items={d.next} /></> : null}
            {d?.health && <div className="meta"><b>Health:</b> {d.health}</div>}
          </div>
          {t.history?.length ? <><div className="eyebrow">Overnight runs</div>
            {t.history.map((r) => (
              <div className="card" key={r.ts}>
                <div className="t">{when(r.ts)} <span className={r.ok ? "ok" : "bad"}>{r.ok ? "ok" : "failed"}</span></div>
                <div className="meta">{r.plan_only ? "plan only" : "full cycle"} · {r.moved ?? "?"} moved{r.mins != null ? ` · ${r.mins} min` : ""}{r.calls != null ? ` · ${r.calls} calls` : ""}{r.cost != null ? ` · $${r.cost.toFixed(2)} compute` : ""}</div>
                {r.ended && <div className="meta">{r.ended}</div>}
              </div>))}</> : null}
        </Fold>
        <Fold title="Plan and timeline">
          <TwmBoard b={t.board} surfaces={t.surfaces} />
          {t.plan && <div className="card">
            {t.plan.goal && <div>{t.plan.goal}</div>}
            <div className="eyebrow">Where things stand {t.plan.updated ? `· ${t.plan.updated}` : ""}</div>
            <List items={t.plan.standing} />
          </div>}
          <TimelineView t={t.timeline} />
        </Fold>
        {t.delivery?.available && <Fold title="Delivery plan"><DeliveryView d={t.delivery} /></Fold>}
        {t.decisions_recent?.length ? <Fold title="Recently settled" right={String(t.decisions_recent.length)}>
          {t.decisions_recent.slice().reverse().map((q) => (
            <div className="card" key={q.id}>
              <div className="t">{q.id} · {q.status}</div>
              <div className="meta">{q.q}</div>
              {q.body?.length ? <div className="meta">{q.body.map((b, i) => <div key={i}>{b}</div>)}</div> : null}
              {q.answer ? <div className="meta"><b>Your answer:</b> {q.answer}</div> : null}
              {q.meaning ? <div className="meta"><i>{q.meaning}</i></div> : null}
            </div>))}</Fold> : null}
        {h && Object.keys(h).length ? <Fold title="Build health" right={h.green ? "green" : "red"}>
          <div className="card">
            <div className="t"><span className={h.green ? "ok" : "bad"}>{h.green ? "Gate green" : `Gate red${h.first_failure ? ` (${h.first_failure})` : ""}`}</span> · {h.tier} · {h.head}</div>
            <div className="meta">Phase {h.phase.current ?? "?"} of {h.phase.total ?? "?"}{h.phase.title ? ` — ${h.phase.title}` : ""}</div>
            <div className="meta">{h.probes_total != null ? `${h.probes_total - h.probes_red}/${h.probes_total} probes green` : ""}{h.pivots ? ` · ${h.pivots} open pivot` : ""} · gate run {h.at.replace("T", " ")}</div>
            {h.checks.length > 0 && <div className="checks">{h.checks.map((c) => <span key={c.id} className={`chip ${c.status === "pass" ? "ok" : c.status === "skip" ? "" : "bad"}`}>{c.id}</span>)}</div>}
            {h.unmerged.length > 0 && <><div className="eyebrow">Branches awaiting review</div>{h.unmerged.map((b, i) => <div className="meta" key={i}>◆ {b.headline} · {b.date}</div>)}</>}
          </div></Fold> : null}
      </div>
    </FeedbackCtx.Provider>
  );
}
