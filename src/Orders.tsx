/* Orders for tonight: pick a TWM agent, type exactly what you want, and tonight's run does it first. The button sits on
   every TWM card; the sheet and the list live here. A reply goes through the same inbox as every other one. */
import { useEffect, useState, useSyncExternalStore } from "react";
import type { MouseEvent } from "react";
import { StateLine, useDraft, useSent } from "./Answer.tsx";
import type { Sender } from "./Answer.tsx";
import { orderChange, orderNew, orderUndo } from "./lib/inbox.ts";
import type { OrderAgent, OrderCard } from "./lib/inbox.ts";
import type { TwmOrder } from "./lib/snapshot.ts";
import { stateMark } from "./lib/status.ts";

const AGENTS: [OrderAgent, string, string][] = [["cto", "CTO", "app and code"], ["cio", "CIO", "investments"],
  ["cmo", "CMO", "clients and market"], ["coo", "COO", "compliance, running it"]];
const STATUS: Record<TwmOrder["status"], [string, string]> = { waiting: ["Waiting", "warn"], running: ["Running", "warn"], done: ["Done", "ok"], not_done: ["Not done", "bad"] };

/** True once Bench takes orders from this phone; set by App before any card draws. */
let offered = false;
export const setOrdersOffered = (v: boolean) => { offered = v; };

interface Ask { card?: OrderCard | null; agent?: OrderAgent | ""; text?: string; order?: string; about?: string }
let asked: Ask | null = null;
const subs = new Set<() => void>();
const setAsk = (a: Ask | null) => { asked = a; subs.forEach((f) => f()); };
const useAsk = () => useSyncExternalStore((f) => { subs.add(f); return () => { subs.delete(f); }; }, () => asked);

/** What was sent from this phone and is not in a snapshot yet. */
interface Pending { rid: string; order: string; op: "new" | "edit" | "undo"; agent: string; text: string; about: string }
const KEEP = "bm-orders";
const pendings = (): Pending[] => { try { return JSON.parse(localStorage.getItem(KEEP) || "[]") as Pending[]; } catch { return []; } };
const remember = (p: Pending) => { try { localStorage.setItem(KEEP, JSON.stringify([...pendings(), p].slice(-20))); } catch { /* ignore */ } };
const key = (rid: string) => `o:${rid}`;

export function OrderButton({ kind, id, title, detail = "", who = "" }: { kind: string; id: string; title: string; detail?: string; who?: string }) {
  if (!offered) return null;
  const guess = (/\b(cto|cio|cmo|coo)\b/i.exec(who)?.[1].toLowerCase() ?? "") as OrderAgent | "";
  const tap = (e: MouseEvent) => {
    e.preventDefault(); e.stopPropagation();          // inside a row's summary: the row must not open
    setAsk({ card: { kind, key: id.slice(0, 200), title: title.slice(0, 200), detail: detail.slice(0, 1000) }, agent: guess });
  };
  return <button type="button" className="ord-btn" onClick={tap}>Order</button>;
}

function Composer({ a, send }: { a: Ask; send: Sender }) {
  const about = a.card?.title ?? a.about ?? "";
  const draftKey = `order:${a.order ?? (a.card ? `${a.card.kind}:${a.card.key}` : "new")}`;
  const [d, setD, clear] = useDraft<{ agent: string; text: string } | null>(draftKey, null);
  const agent = (d?.agent ?? a.agent ?? "") as OrderAgent | "", text = d?.text ?? a.text ?? "";
  const { mark } = useSent();
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const go = async () => {
    if (!agent) return setErr("Pick who does it.");
    if (!text.trim()) return setErr("Write the order first.");
    setBusy(true); setErr("");
    const p = a.order ? orderChange(a.order, agent, text) : orderNew(agent, text, a.card ?? null);
    const m = await send(p);
    setBusy(false);
    if (m) return setErr(m);
    remember({ rid: p.id, order: a.order ?? p.id, op: a.order ? "edit" : "new", agent, text: text.trim(), about });
    mark(key(p.id)); clear(); setAsk(null);
  };
  return (
    <div className="scrim" onClick={() => setAsk(null)}>
      <div className="sheet" role="dialog" aria-label="Order for tonight" onClick={(e) => e.stopPropagation()}>
        <h2>{a.order ? "Change the order" : "Order for tonight"}</h2>
        {about ? <div className="meta">About: {about}</div> : null}
        <div className="ord-agents" role="group" aria-label="Who does it">
          {AGENTS.map(([k, n, what]) => <button key={k} type="button" aria-pressed={agent === k} className={agent === k ? "on" : ""} onClick={() => setD({ agent: k, text })}><b>{n}</b><span>{what}</span></button>)}
        </div>
        <textarea className="ans" rows={6} maxLength={4000} value={text} onChange={(e) => setD({ agent, text: e.target.value })} aria-label="Your order" placeholder="Say exactly what you want done" />
        <div className="meta">It runs first at 11 PM, ahead of everything else. Send by 10:45 PM for tonight. Nothing is sent outside.</div>
        {err && <div className="err">{err}</div>}
        <div className="row"><button className="primary" disabled={busy} onClick={() => void go()}>{a.order ? "Save" : "Send order"}</button><button onClick={() => setAsk(null)}>Cancel</button></div>
      </div>
    </div>
  );
}

/** Drawn once, by App, so a card on any screen can open it. */
export function OrderSheet({ send }: { send: Sender }) {
  const a = useAsk();
  useEffect(() => () => setAsk(null), []);
  return a ? <Composer key={a.order ?? a.card?.key ?? "new"} a={a} send={send} /> : null;
}

function One({ o, send, held }: { o: TwmOrder; send: Sender; held?: Pending }) {
  const { at, mark } = useSent();
  const [err, setErr] = useState("");
  const [word, tone] = STATUS[o.status] ?? [o.status, "dim"];
  const m = held ? stateMark(key(held.rid), false, at(key(held.rid))) : null;
  const undo = async () => {
    const p = orderUndo(o.id);
    const bad = await send(p);
    if (bad) setErr(bad); else { remember({ rid: p.id, order: o.id, op: "undo", agent: o.agent, text: o.text, about: o.about }); mark(key(p.id)); }
  };
  return (
    <div className={`card sc-edge ${tone}`}>
      <div className="sc-head"><span className="t">{o.agent.toUpperCase()}{o.about ? `, about ${o.about}` : ""}</span><span className={`chip ${tone}`}>{word}</span></div>
      <div className="ord-text">{held?.op === "edit" ? held.text : o.text}</div>
      {o.status === "done" ? <p className="tw-rest">{o.summary}</p> : null}
      {o.reason ? <div className="need-fact"><b>{o.status === "waiting" ? "Still waiting" : "Why not"}</b>{o.reason}</div> : null}
      {o.report ? <details className="more"><summary>Read what it did</summary><div className="ord-report">{o.report}</div>
        {o.files.length ? <div className="meta">Files: {o.files.join(", ")}</div> : null}</details> : null}
      {o.when ? <div className="meta">{o.when}</div> : null}
      {m ? <StateLine m={m} /> : null}
      {offered && !held && o.editable ? <div className="row">
        <button onClick={() => setAsk({ order: o.id, agent: o.agent, text: o.text, about: o.about })}>Edit</button>
        <button onClick={() => void undo()}>Undo</button></div> : null}
      {offered && o.status === "not_done" ? <div className="row">
        <button onClick={() => setAsk({ agent: o.agent, text: o.text, card: o.about ? { kind: "order", key: o.id, title: o.about, detail: "" } : null })}>Send again</button></div> : null}
      {err && <div className="err">{err}</div>}
    </div>
  );
}

/** "Orders for tonight" at the top of the TWM tab. */
export function OrderList({ orders, applied, send }: { orders?: TwmOrder[]; applied: string[]; send: Sender }) {
  const { at } = useSent();
  useAsk();                                           // redraw when the sheet closes, so a new order shows
  if (!orders) return null;
  const held = pendings().filter((p) => at(key(p.rid)) && !applied.includes(p.rid));
  const fresh = held.filter((p) => p.op === "new" && !orders.some((o) => o.id === p.order));
  const heldFor = (id: string) => held.filter((p) => p.order === id && p.op !== "new").at(-1);
  // Open ones always show; finished ones past the newest three sit behind one tap.
  const shown = orders.filter((o) => heldFor(o.id)?.op !== "undo");
  const finished = shown.filter((o) => o.status === "done" || o.status === "not_done").slice(3);
  const card = (o: TwmOrder) => <One key={o.id} o={o} send={send} held={heldFor(o.id)} />;
  return (
    <section aria-label="Orders for tonight">
      <div className="sc-row-h"><h2>Orders for tonight</h2>{offered ? <button className="primary ord-new" onClick={() => setAsk({})}>New order</button> : null}</div>
      {fresh.map((p) => (
        <div className="card sc-edge warn" key={p.rid}>
          <div className="t">{p.agent.toUpperCase()}{p.about ? `, about ${p.about}` : ""}</div>
          <div className="ord-text">{p.text}</div>
          <StateLine m={stateMark(key(p.rid), false, at(key(p.rid)))} />
        </div>))}
      {shown.filter((o) => !finished.includes(o)).map(card)}
      {finished.length ? <details className="more"><summary>Earlier orders ({finished.length})</summary>{finished.map(card)}</details> : null}
      {!orders.length && !fresh.length ? <div className="meta">Nothing ordered. An order runs first in tonight's run, ahead of everything else.</div> : null}
    </section>
  );
}
