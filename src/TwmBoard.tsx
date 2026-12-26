import { useMemo, useState } from "react";
import type { Board, BoardBlock, Surfaces } from "./lib/snapshot.ts";
import Comment, { FEEDBACK_FILES } from "./Comment.tsx";

type Seg = { kind: "sprint" | "month" | "quarter"; x: number; w: number; a: number; z: number; label: string; current: boolean; blocks: Record<string, BoardBlock | string | string[]> };
const W = { sprint: 150, month: 120, quarter: 140 };
const LH = 76, HEAD = 24;
const sdot = (s: string) => `sdot ${s === "on track" ? "ok" : s === "at risk" ? "warn" : s ? "bad" : "dim"}`;
const HEALTH: Record<string, string> = { ran: "Ran last night", failed: "Failed last night", skipped: "Skipped last night", planned: "Planned only last night", missed: "Didn't run last night", none: "No runs yet" };

/** Summary strip plus one horizontal plan: sprints, then months, then quarters. Scrolls sideways inside its own box. */
const LANE_FULL: Record<string, string> = { "Client acq.": "Client acquisition" };
const plainLabel = (t: string) => t.replace(/[*`]/g, "").split("(")[0].trim();

export default function TwmBoard({ b, surfaces }: { b?: Board; surfaces?: Surfaces }) {
  const [pick, setPick] = useState<string | null>(null);
  const g = useMemo(() => {
    if (!b?.available) return null;
    const segs: Seg[] = []; let x = 0;
    const add = (kind: Seg["kind"], o: { start: string; end: string; blocks: Seg["blocks"] }, label: string, current = false) => {
      segs.push({ kind, x, w: W[kind], a: Date.parse(o.start), z: Date.parse(o.end) + 864e5, label, current, blocks: o.blocks }); x += W[kind];
    };
    b.sprints?.forEach((o) => add("sprint", o, `Sprint ${o.n}`, o.current));
    b.months?.forEach((o) => add("month", o, `to ${o.label.replace(/\(.*$/, "").trim()}`));
    b.quarters?.forEach((o) => add("quarter", o, o.title.split(":")[0]));
    const xOf = (iso: string) => {
      const t = Date.parse(iso);
      const s = segs.find((q) => t >= q.a && t < q.z) ?? (segs.length && t < segs[0].a ? segs[0] : segs[segs.length - 1]);
      return s.x + Math.max(0, Math.min(1, (t - s.a) / (s.z - s.a))) * s.w;
    };
    return { segs, total: x, xOf };
  }, [b]);
  if (!b?.available || !b.strip || !g || !g.segs.length) return null;
  const st = b.strip, lanes = b.lanes ?? [];
  const H = HEAD + lanes.length * LH + 30;
  const detail: Record<string, string[]> = {};
  const target: Record<string, { file: string; where: string; item: string }> = {};
  const blocks = lanes.flatMap((lane, li) => g.segs.map((s, si) => {
    const v = s.blocks[lane]; if (!v) return null;
    const text = typeof v === "string" ? v : Array.isArray(v) ? v[0] : v.goal; if (!text) return null;
    const id = `${si}-${li}`;
    detail[id] = typeof v === "string" ? [`${s.label} · ${lane}`, v] : Array.isArray(v) ? [`${s.label} · ${lane}`, ...v]
      : [`${s.label} · ${lane}${v.status ? ` (${v.status})` : ""}`, v.goal, v.done ? `Done means: ${v.done}` : "", v.status_text];
    const status = typeof v === "object" && !Array.isArray(v) ? v.status : "";
    const full = LANE_FULL[lane] ?? lane;
    target[id] = s.kind === "sprint" ? { file: FEEDBACK_FILES.timeline, where: `${s.label} > ${full}`, item: text }
      : s.kind === "month" ? { file: FEEDBACK_FILES.timeline, where: `Months 2–3 > ${plainLabel(s.label.replace(/^to /, ""))} > ${full}`, item: text }
      : { file: FEEDBACK_FILES.timeline, where: `${s.label} > ${full}`, item: text };
    return <button key={id} className={`blk k-${s.kind}${s.current ? " cur" : ""}`} onClick={() => setPick(id)}
      style={{ left: s.x + 2, width: s.w - 4, top: HEAD + li * LH + 4, height: LH - 8 }}>
      {status && <span className={sdot(status)} />} {text}</button>;
  }));
  /* Milestones closer than a marker's width share one marker; a tap shows them all. */
  const marks: { x: number; wade: boolean; ids: string[] }[] = [];
  (b.milestones ?? []).map((m, i) => ({ m, i, x: Math.max(11, g.xOf(m.date)) })).sort((p, q) => p.x - q.x).forEach(({ m, i, x }) => {
    const id = `m${i}`; detail[id] = [`${m.wade ? "✋ " : ""}${m.name}`, m.date + (m.status ? ` · ${m.status}` : "")];
    target[id] = { file: m.source === "delivery" ? FEEDBACK_FILES.delivery : FEEDBACK_FILES.timeline, where: "Milestones", item: m.name };
    const last = marks.at(-1);
    if (last && x - last.x < 30) { last.ids.push(id); last.wade ||= m.wade; } else marks.push({ x, wade: m.wade, ids: [id] });
  });
  const miles = marks.map(({ x, wade, ids }) => (
    <button key={ids[0]} className={`ms${wade ? " wade" : ""}`} aria-label={ids.map((k) => detail[k][0]).join("; ")} onClick={() => setPick(ids.join(" "))}
      style={{ left: x - 11, top: H - 28 }}>{ids.length > 1 ? <span>{ids.length}</span> : null}</button>));
  const picked = (pick ?? "").split(" ").filter((k) => detail[k]);
  const hl = st.health, ms = st.milestone, sp = st.sprint;
  const stale = (surfaces?.available ? surfaces.surfaces ?? [] : []).filter((x) => !x.ok);
  return (
    <>
      <div className="board-strip">
        <div className="card"><div className="eyebrow">Your decisions</div><b className={st.decisions.total ? "warn" : "ok"}>{st.decisions.total}</b>
          <div className="meta">{st.decisions.queue} queued · {st.decisions.desk} on the desk</div></div>
        <div className="card"><div className="eyebrow">This sprint</div>{sp ? <><b>{sp.n}</b> <span className="meta">day {sp.day} of {sp.of}</span>
          <div className="meta">{sp.goals.map((q) => <span key={q.lane}><span className={sdot(q.status)} /> {q.lane.split(" ")[0]} </span>)}</div></> : <b>-</b>}</div>
        <div className="card"><div className="eyebrow">Next milestone</div>{ms ? <><b>{ms.days}</b> <span className="meta">days</span>
          <div className="meta">{ms.wade ? "✋ " : ""}{ms.name}</div></> : <b>-</b>}</div>
        <div className="card"><div className="eyebrow">Health</div>
          <b className={hl.last === "ran" ? "ok" : hl.last === "failed" || hl.last === "missed" ? "bad" : "warn"}>{HEALTH[hl.last] ?? hl.last}</b>
          <div className="meta">{hl.of ? `${hl.nights} of ${hl.of} nights this sprint` : "sprint starts soon"}{hl.ended ? ` · ${hl.ended}` : ""}</div>
          {stale.length > 0 && <div className="meta warn">⚠ {stale.length} out of date: {stale.map((x) => `${x.surface}${x.why ? ` (${x.why})` : ""}`).join("; ")}</div>}
          <div className="nights">{hl.days.map((d) => <span key={d.date} className={`night n-${d.state}`} title={`${d.date} ${d.state}`} />)}</div></div>
      </div>
      <div className="eyebrow">Plan on one line</div>
      <div className="meta">Sprints, then months, then quarters. Swipe sideways; tap a block. ◆ milestone, ✋ only you.</div>
      <div className="gscroll"><div className="gantt" style={{ width: g.total, height: H }}>
        {g.segs.map((s, i) => <div key={i} className="sh" style={{ left: s.x, width: s.w }}>{s.label}</div>)}
        {lanes.map((l, li) => <div key={l} className="lane" style={{ top: HEAD + li * LH, height: LH }}><span>{l}</span></div>)}
        {blocks}{miles}
        <div className="today" style={{ left: g.xOf(b.today ?? "") }} />
      </div></div>
      {picked.length > 0 && <div className="card pop">
        <button className="fb-btn" onClick={() => setPick(null)}>Close</button>
        {picked.map((k) => <div key={k}>
          {detail[k].filter(Boolean).map((t, i) => i === 0 ? <div className="t" key={i}>{t}</div> : <div key={i} className={i > 1 ? "meta" : ""}>{t}</div>)}
          {target[k] && <div onClick={(e) => e.stopPropagation()}><Comment {...target[k]} /></div>}</div>)}</div>}
    </>
  );
}
