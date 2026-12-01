import type { LpYear } from "./lib/snapshot.ts";

const CX = 180, CY = 135, R = 86;
const name = (p: LpYear["periods"][number]) => `LP ${p.lp.replace(/^LP/, "")}${p.to_date ? " so far" : ""}`;

/** The school report's year-to-date spider chart: hours per subject added up period by period, target dashed. */
export default function YearChart({ year, short }: { year: LpYear; short: (s: string) => string }) {
  const { subjects, periods } = year;
  if (subjects.length < 3 || !periods.length) return null;
  const sums = subjects.map(() => 0);
  const running = periods.map((p) => sums.map((_, i) => (sums[i] += (p.minutes[i] ?? 0) / 60)));
  const target = subjects.map((_, i) => (year.target[i] ?? 0) / 60);
  const total = running[running.length - 1];
  const top = Math.max(1, ...total, ...target);
  const at = (i: number, v: number, extra = 0) => {
    const a = -Math.PI / 2 + (2 * Math.PI * i) / subjects.length, r = (R * v) / top + extra;
    return [CX + r * Math.cos(a), CY + r * Math.sin(a)];
  };
  const ring = (values: number[]) => values.map((v, i) => at(i, v).map((n) => n.toFixed(1)).join(",")).join(" ");
  const shade = (k: number) => (periods.length < 2 ? 1 : 0.3 + (0.7 * k) / (periods.length - 1));
  return (
    <div className="card">
      <div className="t">Year to date: hours by subject</div>
      <svg className="hs-radar" viewBox="0 0 360 270" role="img" aria-label={subjects.map((s, i) => `${s} ${total[i].toFixed(1)} hours`).join(", ")}>
        {[0.25, 0.5, 0.75, 1].map((f) => <polygon className="grid" key={f} points={ring(subjects.map(() => top * f))} />)}
        {subjects.map((s, i) => {
          const [x, y] = at(i, top), [lx, ly] = at(i, top, 14);
          const anchor = Math.abs(lx - CX) < 12 ? "middle" : lx > CX ? "start" : "end";
          const dy = ly < CY - R ? -9 : 0;
          return <g key={s}><line className="grid" x1={CX} y1={CY} x2={x} y2={y} />
            <text x={lx} y={ly + dy} textAnchor={anchor}>{short(s)}<tspan x={lx} dy="13" className="val">{total[i].toFixed(1)} h</tspan></text></g>;
        })}
        {running.map((v, k) => <polygon className="through" key={periods[k].lp} points={ring(v)} strokeOpacity={shade(k)} />)}
        <polygon className="target" points={ring(target)} />
      </svg>
      <div className="meta">{periods.map((p, k) => <span className="hs-key" key={p.lp}><i style={{ opacity: shade(k) }} />Through {name(p)}</span>)}<span className="hs-key"><i className="target" />Steady-pace target</span></div>
      {subjects.map((s, i) => <div className="meta" key={s}>{short(s)}: {total[i].toFixed(1)} h · target {target[i].toFixed(1)} h</div>)}
    </div>
  );
}
