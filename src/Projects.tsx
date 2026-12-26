import { useState } from "react";
import { areaModels } from "./lib/projects.ts";
import type { AreaIn, LiveThread, ProjectCard } from "./lib/projects.ts";

const KEY = "bm-area";
const saved = () => { try { return localStorage.getItem(KEY) ?? ""; } catch { return ""; } };

const ThreadLine = ({ t }: { t: LiveThread }) => (
  <div className="pj-thread"><span className={`chip${t.needs_you ? " warn" : ""}`}>{t.needs_you ? "needs you" : t.status}</span>{t.title}</div>
);

function Card({ c }: { c: ProjectCard }) {
  const [all, setAll] = useState(false);
  const [full, setFull] = useState<number | null>(null);
  const live = c.threads.filter((t) => t.needs_you || t.status === "working");
  const done = c.threads.length - live.length;
  return (
    <div className={`pj-card pj-${c.tone}`}>
      <div className="pj-head"><b>{c.label}</b><span className="pj-pill">{c.pill}</span></div>
      {c.items.length ? <div className="pj-bar" aria-hidden="true">{c.items.slice(0, 24).map((i, n) => <i key={n} className={i.yours ? "y" : ""} />)}</div> : null}
      <ul>{(all ? c.items : c.items.slice(0, 3)).map((i, n) => (
        <li key={n} className={`${i.yours ? "y" : ""}${full === n ? " full" : ""}`}>
          <button onClick={() => setFull(full === n ? null : n)} aria-expanded={full === n}><span>{i.text}</span></button>
        </li>))}</ul>
      {c.items.length > 3 ? <button className="pj-more" onClick={() => setAll(!all)}>{all ? "Show fewer ▴" : `${c.items.length - 3} more ▾`}</button> : null}
      {live.map((t, n) => <ThreadLine key={n} t={t} />)}
      {done ? <div className="meta">{done} finished thread{done === 1 ? "" : "s"} still open</div> : null}
    </div>
  );
}

/** Spaces across the top, the chosen space's projects below with what is open in each. */
export default function Projects({ areas, threads }: { areas: AreaIn[]; threads: LiveThread[] }) {
  const [pick, setPick] = useState(saved);
  const models = areaModels(areas, threads);
  const sel = models.find((a) => a.name === pick) ?? models[0];
  if (!sel) return null;
  const choose = (name: string) => { setPick(name); try { localStorage.setItem(KEY, name); } catch { /* per-viewer convenience only */ } };
  const rest = threads.filter((t) => !areas.some((a) => a.name === t.area));
  return (
    <>
      <div className="pj-strip">{models.map((a) => (
        <button key={a.name} className={`pj-area pj-${a.tone}`} aria-pressed={a === sel} onClick={() => choose(a.name)}>
          <span className="pj-name">{a.name}</span><span><b>{a.open}</b> open</span><span className="pj-foot">{a.foot}</span>
        </button>))}</div>
      {sel.cards.map((c, n) => <Card key={`${sel.name}:${c.key || n}`} c={c} />)}
      {sel.loose.length ? <div className="pj-card pj-open">{sel.loose.map((t, n) => <ThreadLine key={n} t={t} />)}</div> : null}
      {sel.quiet.length ? <div className="pj-quiet">{sel.quiet.map((q) => <span key={q}>✓ {q}</span>)}</div> : null}
      {rest.length ? <div className="pj-card pj-open">{rest.map((t, n) => <ThreadLine key={n} t={t} />)}</div> : null}
    </>
  );
}
