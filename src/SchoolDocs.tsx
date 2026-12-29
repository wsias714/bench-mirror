/* School's documents: what the school has, the school's own papers, the worksheet folders, books and movies. */
import { useState } from "react";
import type { Homeschool, SchoolDoc, SchoolYear } from "./lib/snapshot.ts";
import { lpName, sentPeriods, shortDay } from "./lib/school.ts";
import { DocLink } from "./SchoolParts.tsx";
import type { Read } from "./SchoolParts.tsx";
import { MediaList } from "./SchoolReport.tsx";

export default function SchoolDocs({ h, y, read }: { h: Homeschool; y: SchoolYear; read: Read }) {
  const sent = sentPeriods(y);
  const [lp, setLp] = useState("");
  const period = sent.find((p) => p.id === lp) ?? sent[sent.length - 1];
  const mine = period ? y.docs.filter((d) => d.lp === period.id && (d.kind === "sample" || d.kind === "report")) : [];
  const papers = y.docs.filter((d) => d.kind === "school");
  const folder = y.docs.filter((d) => d.kind === "school_folder");
  const row = (d: SchoolDoc, title = d.title) => (
    <DocLink key={d.id} doc={d} read={read} className="sc-link">
      <span className="sc-what2"><span>{title}</span>{d.date ? <span className="meta">{shortDay(d.date)}</span> : null}</span>
    </DocLink>);

  return (
    <>
      <h2>Sent to the school</h2>
      {!period ? <div className="card"><div className="meta">Nothing has been sent yet this year.</div></div> : <>
        {sent.length > 1 && <div className="hs-filters" role="group" aria-label="Learning period">
          {sent.map((p) => <button key={p.id} type="button" className={p.id === period.id ? "on" : ""} aria-pressed={p.id === period.id} onClick={() => setLp(p.id)}>{lpName(p)}</button>)}
        </div>}
        {period.kids.map((k) => (
          <div key={k.name}>
            <div className="eyebrow">{k.name}</div>
            <div className="folds">
              {mine.filter((d) => d.child === k.name).sort((a, b) => (a.kind === b.kind ? a.date.localeCompare(b.date) : a.kind === "sample" ? -1 : 1))
                .map((d) => row(d, d.kind === "report" ? "LP report" : d.subject))}
            </div>
          </div>))}
        {period.folder_url && <a className="btn wide" href={period.folder_url} target="_blank" rel="noreferrer">{lpName(period)} folder in Drive ↗</a>}
      </>}

      <h2>School papers</h2>
      <div className="folds">
        {papers.map((d) => row(d))}
        {folder.map((d) => row(d))}
      </div>

      {(y.worksheets?.length || y.upload_url) ? <>
        <h2>All worksheets</h2>
        <div className="folds">
          {(y.worksheets ?? []).map((w) => <a className="sc-link out" key={w.child} href={w.url} target="_blank" rel="noreferrer">
            <span className="sc-what2"><span>{w.child}’s worksheets</span><span className="meta">{w.files} files in Drive, by learning period</span></span></a>)}
          {y.upload_url && <a className="sc-link out" href={y.upload_url} target="_blank" rel="noreferrer"><span className="sc-what2"><span>The school’s upload folder</span><span className="meta">What the teacher sees</span></span></a>}
        </div>
      </> : null}

      {h.media?.length ? <MediaList items={h.media} /> : null}
    </>
  );
}
