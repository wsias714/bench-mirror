import { useState } from "react";
import type { ReactNode } from "react";
import type { BoardBlock, Twm } from "./lib/snapshot.ts";
import Comment, { FEEDBACK_FILES } from "./Comment.tsx";
import Fold from "./Fold.tsx";
import { Folded, Head, Row } from "./TwmYou.tsx";
import { longDay, shortDay, weekDay } from "./lib/twm.ts";
import type { TwmBrief } from "./lib/twm.ts";

const TONE: Record<string, string> = { done: "ok", "on track": "ok", "at risk": "warn", late: "bad", blocked: "bad" };
const ORDER = ["late", "at risk", "not started", "on track", "done"];
const LANE: Record<string, string> = { "Client acq.": "Client acquisition" };
const Pill = ({ s, text }: { s: string; text?: string }) => <span className={`sc-pill ${TONE[s] ?? ""}`}>{text ?? (s || "no status")}</span>;
const cap = (s: string) => s.slice(0, 1).toUpperCase() + s.slice(1);
const List = ({ items }: { items?: string[] }) => (items?.length ? <ul className="twm-list">{items.map((x, i) => <li key={i}>{x}</li>)}</ul> : null);
const stamp = (ts: string) => `${shortDay(ts)} ${ts.slice(11, 16)}`;

/** "Tue 2026-12-29 23:00:00 PST" as "Tue 11 PM"; "" when Bench couldn't read the timer. */
function nextRun(s: string | undefined): string {
  const x = /^(\w{3}) \d{4}-\d\d-\d\d (\d\d):(\d\d)/.exec(s ?? "");
  if (!x) return "";
  const h = +x[2];
  return `${x[1]} ${h % 12 || 12}${x[3] === "00" ? "" : `:${x[3]}`} ${h < 12 ? "AM" : "PM"}`;
}
export const whatNext = (t: Twm) => (t.running ? "TWM is running now." : t.paused ? "TWM is paused." : nextRun(t.next_run) ? `Next run ${nextRun(t.next_run)}.` : "");

export function lastNight(t: Twm, b: TwmBrief): { tone: "ok" | "warn" | "bad"; word: string; say: string } {
  const bad = ["failed", "stopped", "missed"].includes(t.night?.level ?? "");
  const n = b.night.built.length, d = b.night.dropped.length;
  const say = bad ? "Last night's run had a problem"
    : n || d ? `TWM built ${n} thing${n === 1 ? "" : "s"}${d ? ` and dropped ${d}` : ""}`
    : t.last_run?.moved != null ? `TWM moved ${t.last_run.moved} thing${t.last_run.moved === 1 ? "" : "s"}` : "Nothing moved";
  return { tone: bad ? "bad" : t.night?.level === "warn" ? "warn" : "ok", word: bad ? "Problem" : "Finished", say };
}

/** Last night, this sprint, the next two weeks and what is in the way; run history and build health at the end. */
export default function TwmStatus({ t, b }: { t: Twm; b: TwmBrief }) {
  const [open, setOpen] = useState("");
  const night = lastNight(t, b), last = b.nights.at(-1);
  const mins = t.history?.[0]?.mins;
  const failed = b.nights.filter((x) => x.state === "failed").at(-1);
  const sp = t.board?.strip?.sprint;
  const cur = t.board?.sprints?.find((s) => s.current);
  const goals = Object.entries(cur?.blocks ?? {}).filter((e): e is [string, BoardBlock] => typeof e[1] === "object" && !Array.isArray(e[1]));
  const two = (s: string) => b.two_weeks.filter((r) => (r.status || "not started") === s);
  const counts = ORDER.map((s) => [s, two(s).length] as const);
  const h = t.health, d = t.digest;

  const planRow = (r: TwmBrief["two_weeks"][number]): ReactNode => {
    const full = t.delivery?.next14?.[r.i];
    return (
      <Row key={r.i} bar={r.status === "late" ? "bad" : r.status === "at risk" ? "due" : ""} age={[r.when.slice(0, 3), r.when.slice(4)]} title={r.head} order={{ kind: "plan", id: r.head, who: r.who }}
        meta={<>{r.you ? <b>You</b> : r.who}{r.was ? `, first due ${r.was}` : ""}</>}>
        {full ? <>
          <p className="tw-rest">{full.c1}</p>
          {full.status_text ? <div className="need-fact"><b>Where it stands</b>{cap(full.status_text)}</div> : null}
          <Comment file={FEEDBACK_FILES.delivery} where="Next 14 days" item={full.c1} />
        </> : null}
      </Row>
    );
  };

  return (
    <>
      <section className={`card sc-edge ${night.tone}`}>
        <div className="sc-head"><span className="t">Last night{last ? `, ${longDay(last.date)}` : ""}</span><span className={`sc-pill solid ${night.tone}`}>{night.word}</span></div>
        <h2 className="sc-say">{night.say}</h2>
        {night.tone === "bad" && t.night?.line ? <p className="sc-p">{t.night.line}</p> : null}
        <p className="sc-p dim">{[mins != null ? `It ran ${mins >= 60 ? `${Math.floor(mins / 60)} h ` : ""}${mins % 60} min.` : "", whatNext(t)].filter(Boolean).join(" ")}</p>
        {b.nights.length ? <div className="sc-strip tw-nights">
          {b.nights.map((x) => (
            <button key={x.date} className={x.state === "ok" ? "sent" : x.state === "failed" ? "fail" : x.state === "plan" ? "open" : ""} aria-label={`${longDay(x.date)}: ${x.state}, ${x.moved ?? 0} moved`}
              onClick={() => setOpen(open === x.date ? "" : x.date)}><i /><span>{weekDay(x.date)}</span></button>))}
        </div> : null}
        {open ? <p className="meta">{(() => { const x = b.nights.find((n) => n.date === open)!; return `${longDay(x.date)}: ${x.state === "none" ? "no run" : `${x.state === "ok" ? "finished" : x.state === "plan" ? "planned only" : "failed"}, ${x.moved ?? 0} moved`}.`; })()}</p> : null}
        {failed ? <p className="meta">{longDay(failed.date)} failed. TWM stops itself after {t.failures?.stop_after ?? 2} failures; the count is {t.failures?.consecutive ?? "unknown"}.</p> : null}
      </section>
      {d?.health ? <p className="meta">{d.health}</p> : null}

      {b.night.built.length || b.night.dropped.length ? <>
        <Head t="Built last night" r={b.night.built.length ? "in the app now" : ""} />
        <div className="folds">
          {b.night.built.map((x, i) => (
            <Row key={i} bar="ok" title={x.title} meta={x.area} order={{ kind: "built", id: x.title, detail: x.line, who: x.area }}><p className="tw-rest">{x.line}</p>
              <div className="meta">A comment changes what TWM does next; last night's build stays.</div>
              <Comment file={FEEDBACK_FILES.delivery} where="Last night" item={x.title} /></Row>))}
          {b.night.dropped.map((x, i) => (
            <Row key={`d${i}`} bar="bad" title={x.title} meta={`Dropped. ${x.why}`} order={{ kind: "drop", id: x.title, detail: `${x.line} Dropped: ${x.why}`, who: x.area }}><p className="tw-rest">{x.line}</p>
              <Comment file={FEEDBACK_FILES.delivery} where="Last night" item={x.title} /></Row>))}
        </div></> : null}

      {sp ? <>
        <Head t="This sprint" r={cur ? `ends ${longDay(cur.end)}` : ""} />
        <div className="card">
          <div className="t">Day {sp.day} of {sp.of}</div>
          <div className="sc-dots">{Array.from({ length: sp.of }, (_, i) => <i key={i} className={i < sp.day ? "on" : ""} />)}</div>
          {goals.map(([lane, g]) => (
            <div className="tw-goal" key={lane}>
              <div className="sc-head"><b>{LANE[lane] ?? lane}</b><Pill s={g.status} /></div>
              <div>{g.goal.replace(/ \(re-planned.*?\)/, "")}</div>
              {g.status_text && g.status_text.toLowerCase() !== g.status ? <div className="meta">{cap(g.status_text)}</div> : null}
              <Comment file={FEEDBACK_FILES.timeline} where={`Sprint ${sp.n} > ${LANE[lane] ?? lane}`} item={g.goal} />
            </div>))}
        </div></> : null}

      {b.two_weeks.length ? <>
        <Head t="Next two weeks" r={`${b.two_weeks.length} items`} />
        <div className="card">
          {b.plan_stale ? <p className="tw-stale">The plan was written {longDay(b.plan_written)}, so last night's work isn't in it.</p> : null}
          <div className="tw-bar14" role="img" aria-label={counts.map(([s, n]) => `${n} ${s}`).join(", ")}>
            {counts.filter(([, n]) => n).map(([s, n]) => <i key={s} className={s.replace(" ", "-")} style={{ flex: n }} />)}</div>
          <div className="tw-key">{counts.filter(([, n]) => n).map(([s, n]) => <span key={s}><i className={s.replace(" ", "-")} /><b>{n}</b> {s}</span>)}</div>
        </div>
        {two("late").length ? <><div className="tw-gh">Late</div><Folded rows={two("late").map(planRow)} what="late" /></> : null}
        <div className="folds">
          {ORDER.slice(1).filter((s) => two(s).length).map((s) => (
            <details className="tw-grp" key={s}><summary><span>{cap(s)}</span><Pill s={s} text={String(two(s).length)} /></summary>{two(s).map(planRow)}</details>))}
        </div></> : null}

      {t.delivery?.roadblocks?.length ? <>
        <Head t="In the way" r={b.plan_written ? `as of ${shortDay(b.plan_written)}` : ""} />
        <Folded what="roadblocks" rows={t.delivery.roadblocks.map((r) => (
          <Row key={r.n} bar="bad" title={r.title} order={{ kind: "road", id: r.title, detail: r.lines.map((l) => l.text).join(" ") }}>
            {r.lines.map((l, i) => <p className="tw-rest" key={i} style={{ marginLeft: l.depth > 1 ? 10 : 0 }}>{l.text}</p>)}
            <Comment file={FEEDBACK_FILES.delivery} where="Roadblocks" item={r.title} />
          </Row>))} /></> : null}

      <Head t="More" />
      <div className="folds">
        {t.history?.length ? <Fold title="Run history" right={`${t.history.length} runs`}>
          {t.history.map((r) => (
            <div className="card" key={r.ts}>
              <div className="t">{stamp(r.ts)} <span className={r.ok ? "ok" : "bad"}>{r.ok ? "ok" : "failed"}</span></div>
              <div className="meta">{r.plan_only ? "plan only" : "full cycle"}, {r.moved ?? "?"} moved{r.mins != null ? `, ${r.mins} min` : ""}{r.calls != null ? `, ${r.calls} calls` : ""}{r.cost != null ? `, $${r.cost.toFixed(2)} compute` : ""}</div>
              {r.ended && <div className="meta">{r.ended}</div>}
            </div>))}
        </Fold> : null}
        <Fold title="What TWM wrote this morning" right={d?.title?.match(/\d{4}-\d\d-\d\d/) ? shortDay(d.title.match(/\d{4}-\d\d-\d\d/)![0]) : ""}>
          {t.weekly_verdict ? <div className="meta">Weekly report: {t.weekly_verdict}</div> : null}
          {d?.by_role && Object.keys(d.by_role).length
            ? Object.entries(d.by_role).map(([role, rows]) => <div key={role}>{role !== "OTHER" && <div className="meta"><b>{role}</b></div>}<List items={rows} /></div>)
            : <List items={d?.moved} />}
          {d?.next?.length ? <><div className="meta"><b>Next</b></div><List items={d.next} /></> : null}
        </Fold>
        {h && Object.keys(h).length ? <Fold title="Build health" right={h.green ? "green" : "red"}>
          <div className="card">
            <div className="t"><span className={h.green ? "ok" : "bad"}>{h.green ? "Gate green" : `Gate red${h.first_failure ? ` (${h.first_failure})` : ""}`}</span>, {h.tier}, {h.head}</div>
            <div className="meta">Phase {h.phase.current ?? "?"} of {h.phase.total ?? "?"}{h.phase.title ? `: ${h.phase.title}` : ""}</div>
            <div className="meta">{h.probes_total != null ? `${h.probes_total - h.probes_red}/${h.probes_total} probes green` : ""}{h.pivots ? `, ${h.pivots} open pivot` : ""}, gate run {h.at.replace("T", " ")}</div>
            {h.checks.length > 0 && <div className="checks">{h.checks.map((c) => <span key={c.id} className={`chip ${c.status === "pass" ? "ok" : c.status === "skip" ? "" : "bad"}`}>{c.id}</span>)}</div>}
            {h.unmerged.length > 0 && <><div className="meta"><b>Branches awaiting review</b></div>{h.unmerged.map((x, i) => <div className="meta" key={i}>{x.headline}, {x.date}</div>)}</>}
          </div></Fold> : null}
      </div>
    </>
  );
}
