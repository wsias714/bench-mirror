import { useState } from "react";
import { rowLater, sentKey } from "./lib/inbox.ts";
import { aheadLine, decisionLine, dueLabel, handledLine, planToday, putOff, settled } from "./lib/snapshot.ts";
import type { Ev, NeedCard, PutOff, Snapshot } from "./lib/snapshot.ts";
import { useSent } from "./Answer.tsx";
import type { Sender } from "./Answer.tsx";
import CardNotes from "./CardNotes.tsx";
import NeedCardRow, { HiddenKinds } from "./NeedCard.tsx";
import { JustAdded } from "./QuickAdd.tsx";
import { taskKey } from "./RowActions.tsx";

export const shortDate = (iso: string) => {
  const d = new Date(`${iso}T12:00:00`);
  return Number.isNaN(d.getTime()) ? "" : d.toLocaleDateString("en-US", { month: "short", day: "numeric" });
};
export const Empty = ({ text }: { text: string }) => <div className="empty">{text}</div>;

/** Rows and cards he finished or put off leave the screen at once; one still listed after a full Bench pass comes back. */
function useGone(generated: string) {
  const { at } = useSent();
  const gone = (keys: string[]) => keys.some((k) => { const t = at(k); return t > 0 && !settled(t, generated); });
  return {
    row: (e: { id: string }) => gone([taskKey(e)]),
    card: (c: { id: string; row?: string }) => gone([taskKey(c), sentKey("d", "act", c.id), sentKey("d", "mute", c.id)]),
  };
}

/** What he put off, each with a way back. */
function PutOffList({ list, send, can }: { list: PutOff[]; send: Sender; can: boolean }) {
  const { waiting, mark } = useSent();
  const [err, setErr] = useState("");
  if (!list.length) return null;
  const back = async (x: PutOff) => { const m = await send(rowLater(x.id, "")); if (m) setErr(m); else mark(sentKey("d", "back", x.id)); };
  return (
    <details className="need-upkeep">
      <summary className="meta"><b>Put off ({list.length})</b></summary>
      {list.map((x) => (
        <div className="need-hidden" key={x.id}>
          <span>{x.title} <span className="meta">until {shortDate(x.until)}</span></span>
          {waiting(sentKey("d", "back", x.id)) ? <span className="meta">Coming back</span> : can ? <button onClick={() => void back(x)}>Show now</button> : null}
        </div>))}
      {err && <div className="err">{err}</div>}
    </details>
  );
}

export function EventRow({ e, send, can }: { e: Ev; send: Sender; can: boolean }) {
  return (
    <div className="card">
      <div className="t">{e.title}</div>
      <div className="meta"><span className="chip">{e.domain}</span>{e.days !== null && e.days < 0 ? <span className="bad">{dueLabel(e.days)}</span> : dueLabel(e.days)} · {shortDate(e.due)}{e.respaced_from ? ` (moved from ${shortDate(e.respaced_from)})` : ""}</div>
      <CardNotes e={e} send={send} can={can} />
    </div>
  );
}

type Props = { s: Snapshot; now: number; send: Sender; can: boolean };

/** The next seven days, without what he just finished or put off. */
export function WeekView({ s, send, can }: Props) {
  const gone = useGone(s.generated_at);
  const week = s.week.filter((e) => !gone.row(e));
  return week.length ? <>{week.map((e) => <EventRow key={e.id} e={e} send={send} can={can} />)}</> : <Empty text="No deadlines in the next 7 days." />;
}

/** At most five things, the most urgent first as Bench orders them; everything else behind one line that says how many, and says so
    when one of them is due today or overdue. */
export default function TodayView({ s, now, send, can, go }: Props & { go: (t: "twm" | "school") => void }) {
  const gone = useGone(s.generated_at);
  const n = s.needs?.available ? s.needs : undefined;
  const p = planToday(s, gone.card, gone.row);
  const card = (c: NeedCard) => <NeedCardRow key={c.id} c={c} now={now} send={send} can={can} go={go} />;
  const row = (e: Ev) => <EventRow key={e.id} e={e} send={send} can={can} />;
  const desk = (n?.desk_only ?? 0) + (n?.private ?? 0) + (n?.more ?? 0);
  const deskRows = (s.today.more ?? 0) + (s.today.hidden ?? 0);
  return (
    <>
      {n?.unreadable ? <div className="meta warn">{n.unreadable} source{n.unreadable === 1 ? "" : "s"} could not be read, so this may be short.</div> : null}
      <JustAdded />
      {p.now.map(card)}
      {p.nowRows.map(row)}
      {!p.now.length && !p.nowRows.length ? <Empty text="Nothing waits on you." /> : null}
      {desk ? <div className="meta">{desk} waiting on the desktop only</div> : null}
      <details className="more-fold">
        <summary><span><b>{p.more ? `${p.more} more` : "Earlier choices"}</b>{p.dueNow ? <span className="bad"> · {p.dueNow} due today or overdue</span> : null}</span></summary>
        {p.rest.map(card)}
        {p.projects.map((g) => <section key={g.title}><h2>{g.title}</h2>{g.steps.map(card)}</section>)}
        {p.rows.length ? <><h2>Coming up</h2>{p.rows.map(row)}</> : null}
        {deskRows ? <div className="meta">{deskRows} more on the desktop</div> : null}
        {n?.ahead?.length ? (
          <details className="need-upkeep" open>
            <summary className="meta"><b>About to slip ({n.ahead.length})</b></summary>
            {n.ahead.map((a, i) => <div key={i} className="err">{aheadLine(a)}</div>)}
          </details>
        ) : null}
        {p.upkeep.length ? (
          <details className="need-upkeep">
            <summary className="meta"><b>System upkeep ({p.upkeep.length})</b></summary>
            {p.upkeep.map(card)}
          </details>
        ) : null}
        <PutOffList list={putOff(s)} send={send} can={can} />
        {n?.decided?.length ? (
          <details className="need-upkeep">
            <summary className="meta"><b>Your recent choices ({n.decided.length})</b></summary>
            {n.decided.map((d, i) => <div key={i} className={d.ok ? "meta" : "err"}>{d.at.slice(5, 10)} · {d.by} · {decisionLine(d)}</div>)}
          </details>
        ) : null}
        {n?.handled?.length ? (
          <details className="need-upkeep">
            <summary className="meta"><b>Handled overnight ({n.handled.length})</b></summary>
            {n.handled.map((h, i) => <div key={i} className="meta">{h.at.slice(5, 10)} · {handledLine(h)}</div>)}
          </details>
        ) : null}
        {n?.muted?.length ? <HiddenKinds list={n.muted} send={send} can={can} /> : null}
        {n?.levels_digest ? <div className="meta">{n.levels_digest}</div> : null}
      </details>
    </>
  );
}
