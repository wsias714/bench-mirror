/* The Money data and the plan edits in flight, as one hook, so the screens and the Settings sheet share the same
   state: the loaded file, the draft plan (held on the phone until sent), and the send status. */
import { useCallback, useEffect, useRef, useState } from "react";
import { cachedMoney, clearSent, lastSent, loadDraft, loadMoney, saveDraft, savePlan, sendStatus, SENT_NOTE } from "./money.ts";
import type { Draft } from "./money.ts";
import type { MoneyFile, PlanState } from "./moneyTypes.ts";

export const AUTO_SEND_MS = 4000;

export interface MoneyData {
  file: MoneyFile | null;
  offline: boolean;
  error: string;
  /** The plan the screens show: the draft if there is one, else the saved plan. */
  plan: PlanState | undefined;
  /** The file with the shown plan in it, so every screen judges by the same (possibly unsent) numbers. */
  view: MoneyFile | null;
  draft: Draft | null;
  status: string;
  can: boolean;
  setPlan: (next: PlanState) => void;
  sendNow: () => void;
  discard: () => void;
  reload: () => Promise<void>;
}

export function useMoneyData(can: boolean): MoneyData {
  const [file, setFile] = useState<MoneyFile | null>(() => cachedMoney().file);
  const [offline, setOffline] = useState(true);
  const [error, setError] = useState("");
  const [draft, setDraft] = useState<Draft | null>(loadDraft);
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
  useEffect(() => { void reload(); }, [reload, can]);

  const doSend = useCallback(async (d: Draft) => {
    if (timer.current) { clearTimeout(timer.current); timer.current = null; }
    setStatus("Sending…");
    const err = await savePlan(d.state, d.base);
    setStatus(err || SENT_NOTE);
  }, []);
  useEffect(() => () => { if (timer.current) clearTimeout(timer.current); }, []);

  const plan = draft?.state ?? file?.plan;
  const setPlan = useCallback((next: PlanState) => {
    if (!file) return;
    const d = { base: draft?.base ?? file.plan.version, state: next };
    setDraft(d);
    saveDraft(d);
    setStatus("Edited here, sending shortly…");
    if (timer.current) clearTimeout(timer.current);
    if (can) timer.current = setTimeout(() => void doSend(d), AUTO_SEND_MS);
  }, [file, draft, can, doSend]);
  const sendNow = useCallback(() => { if (draft) void doSend(draft); }, [draft, doSend]);
  const discard = useCallback(() => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null; saveDraft(null); setDraft(null); setStatus("");
  }, []);

  const view = file && plan ? { ...file, plan } : file;
  return { file, offline, error, plan, view, draft, status, can, setPlan, sendNow, discard, reload };
}
