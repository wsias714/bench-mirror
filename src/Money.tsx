/* Money: a tabbed shell. Overview, Spending and Plan read money.json (its own file in the app folder);
   Activity is the snapshot's what-changed / recent rows with recategorize and undo. */
import { useCallback, useEffect, useRef, useState } from "react";
import type { Money } from "./lib/snapshot.ts";
import type { Sender } from "./Answer.tsx";
import type { MoneyFile, PlanState } from "./lib/moneyTypes.ts";
import { cachedMoney, clearSent, lastSent, loadDraft, loadMoney, saveDraft, savePlan, sendStatus, SENT_NOTE } from "./lib/money.ts";
import { MoneyOverview } from "./MoneyOverview.tsx";
import { MoneySpending } from "./MoneySpending.tsx";
import MoneyPlan from "./MoneyPlan.tsx";
import MoneyActivity from "./MoneyActivity.tsx";

type Sub = "overview" | "spending" | "plan" | "activity";
const SUBS: [Sub, string][] = [["overview", "Overview"], ["spending", "Spending"], ["plan", "Plan"], ["activity", "Activity"]];
const AUTO_SEND_MS = 4000;

const savedSub = (): Sub => {
  try {
    const s = localStorage.getItem("bm-money-tab");
    return SUBS.some(([k]) => k === s) ? (s as Sub) : "overview";
  } catch { return "overview"; }
};

export default function MoneyView({ data, send, can }: { data?: Money; send: Sender; can: boolean }) {
  const [sub, setSub] = useState<Sub>(savedSub);
  const [file, setFile] = useState<MoneyFile | null>(() => cachedMoney().file);
  const [offline, setOffline] = useState(true);
  const [error, setError] = useState("");
  const [draft, setDraft] = useState(loadDraft);
  const [status, setStatus] = useState("");
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const reload = useCallback(async () => {
    const r = await loadMoney();
    if (r.file) setFile(r.file);
    setOffline(r.offline);
    setError(r.error);
    const st = sendStatus(lastSent(), r.file);
    if (st === "applied") {
      clearSent();
      setStatus("");
      // the plan Bench holds now includes the sent edit; drop the local copy unless newer edits are pending
      const d = loadDraft();
      if (d && r.file && d.base < r.file.plan.version && !timer.current) { saveDraft(null); setDraft(null); }
    } else if (st === "refused") {
      setStatus("Bench did not apply your last plan change (the plan version did not move). It may have changed elsewhere; your edits are kept here, so check them and send again.");
    }
  }, []);
  useEffect(() => { void reload(); }, [reload]);

  const doSend = useCallback(async (d: { base: number; state: PlanState }) => {
    if (timer.current) { clearTimeout(timer.current); timer.current = null; }
    setStatus("Sending…");
    const err = await savePlan(d.state, d.base);
    setStatus(err || SENT_NOTE);
  }, []);
  useEffect(() => () => { if (timer.current) clearTimeout(timer.current); }, []);

  const pick = (s: Sub) => { setSub(s); try { localStorage.setItem("bm-money-tab", s); } catch { /* ignore */ } };
  const plan = draft?.state ?? file?.plan;
  const setPlan = (next: PlanState) => {
    if (!file) return;
    const d = { base: draft?.base ?? file.plan.version, state: next };
    setDraft(d);
    saveDraft(d);
    setStatus("Edited here, sending shortly…");
    if (timer.current) clearTimeout(timer.current);
    if (can) timer.current = setTimeout(() => void doSend(d), AUTO_SEND_MS);
  };
  const discard = () => { if (timer.current) clearTimeout(timer.current); timer.current = null; saveDraft(null); setDraft(null); setStatus(""); };

  return <>
    <nav className="mo-seg mo-tabs" role="tablist" aria-label="Money sections">
      {SUBS.map(([k, label]) => <button key={k} role="tab" aria-selected={sub === k} className={sub === k ? "on" : ""} onClick={() => pick(k)}>{label}</button>)}
    </nav>
    {sub === "activity" ? <MoneyActivity data={data} send={send} can={can} /> : !file ? <div className="empty">{error || "Loading Money…"}</div> : <>
      <div className="stats">{offline ? "Offline copy · " : ""}Data through {file.data_through} · built {file.built_at.slice(0, 16).replace("T", " ")}</div>
      {error && <div className="meta err">{error}</div>}
      {sub === "overview" && <MoneyOverview m={file} offline={offline} />}
      {sub === "spending" && <MoneySpending m={file} />}
      {sub === "plan" && plan && <>
        <MoneyPlan m={file} plan={plan} setPlan={setPlan} />
        <div className="card mp-send">
          <div className="meta" role="status">{status || (draft ? "Edits held here, not sent yet." : "Plan is in sync with Bench.")}</div>
          {draft && <div className="row">
            <button className="primary" disabled={!can} onClick={() => void doSend(draft)} aria-label="Send plan edits now">Send now</button>
            <button onClick={discard} aria-label="Discard plan edits on this phone">Discard my edits</button>
          </div>}
        </div>
      </>}
    </>}
  </>;
}
