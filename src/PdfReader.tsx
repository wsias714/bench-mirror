import { useEffect, useLayoutEffect, useRef, useState } from "react";
import type { ReactNode } from "react";
import { createPortal } from "react-dom";
import { getDocument, GlobalWorkerOptions } from "pdfjs-dist/legacy/build/pdf.mjs";
import type { PDFDocumentProxy, RenderTask } from "pdfjs-dist";
import PdfWorker from "pdfjs-dist/legacy/build/pdf.worker.min.mjs?worker";
import { describeError, dropboxRemote } from "./lib/dropbox.ts";

/* A phone's own PDF view inside an iframe shows page one only, so pages are drawn here with pdf.js: bundled with the
   app (no CDN), its worker precached with the rest of the shell. Pages far from the screen give their memory back. */

const MAX_PIXELS = 12e6;              // iOS refuses a canvas much past 16 million pixels
const ZOOMS = [1, 1.5, 2, 3];

function Page({ pdf, n, width, ratio, root }: { pdf: PDFDocumentProxy; n: number; width: number; ratio: number; root: Element }) {
  const box = useRef<HTMLDivElement>(null);
  const [near, setNear] = useState(false);
  const [tall, setTall] = useState(ratio);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    const o = new IntersectionObserver((es) => setNear(es[es.length - 1].isIntersecting), { root, rootMargin: "120% 0px" });
    if (box.current) o.observe(box.current);
    return () => o.disconnect();
  }, [root]);
  useEffect(() => {
    if (!near) return;
    let live = true, task: RenderTask | undefined;
    const canvas = document.createElement("canvas");
    void (async () => {
      try {
        const page = await pdf.getPage(n);
        if (!live) return;
        const one = page.getViewport({ scale: 1 });
        const r = one.height / one.width;
        setTall(r);
        const dense = Math.min(Math.max(window.devicePixelRatio || 1, 2), Math.sqrt(MAX_PIXELS / (width * width * r)));
        const viewport = page.getViewport({ scale: (width / one.width) * dense });
        canvas.width = Math.floor(viewport.width); canvas.height = Math.floor(viewport.height);
        task = page.render({ canvas, viewport });
        await task.promise;
        if (live) { box.current?.replaceChildren(canvas); setFailed(false); }
      } catch { if (live) setFailed(true); }
    })();
    return () => { live = false; task?.cancel(); canvas.remove(); canvas.width = 0; canvas.height = 0; };
  }, [near, pdf, n, width]);
  return (
    <>
      <div className="reader-page" ref={box} data-page={n} style={{ width, height: Math.round(width * tall) }} />
      {failed && <div className="err">Page {n} couldn't be drawn.</div>}
    </>
  );
}

/** One PDF from the app folder (desk/, or school/ for School documents), full screen: every page, zoom, Back closes it.
    `children` sit after the last page. */
export default function PdfReader({ id, title, onClose, children, dir = "desk" }: { id: string; title: string; onClose: () => void; children?: ReactNode; dir?: "desk" | "school" }) {
  const scroll = useRef<HTMLDivElement>(null);
  const [root, setRoot] = useState<HTMLDivElement | null>(null);
  const [pdf, setPdf] = useState<PDFDocumentProxy | null>(null);
  const [ratio, setRatio] = useState(1.3);
  const [err, setErr] = useState("");
  const [fit, setFit] = useState(0);
  const [zoom, setZoom] = useState(1);
  const [at, setAt] = useState(1);
  const close = useRef(onClose);
  close.current = onClose;

  // The phone's Back (button or swipe) closes the document instead of leaving the app.
  useEffect(() => {
    window.history.pushState({ reader: id }, "");
    const back = () => close.current();
    window.addEventListener("popstate", back);
    document.documentElement.classList.add("reading");
    return () => { window.removeEventListener("popstate", back); document.documentElement.classList.remove("reading"); };
  }, [id]);

  useEffect(() => {
    let live = true, doc: PDFDocumentProxy | undefined;
    const worker = new PdfWorker();
    void (async () => {
      try {
        const blob = await dropboxRemote().readBlob?.(`/${dir}/${id}.pdf`);
        if (!live) return;
        if (!blob) { setErr("This document isn't on the phone yet. Bench copies it within 15 minutes."); return; }
        GlobalWorkerOptions.workerPort = worker;
        doc = await getDocument({ data: await blob.arrayBuffer(), useWasm: false }).promise;
        const v = (await doc.getPage(1)).getViewport({ scale: 1 });
        if (live) { setRatio(v.height / v.width); setPdf(doc); }
      } catch (e) { if (live) setErr(/fetch|network|load failed/i.test(describeError(e)) ? "No connection. Documents need one to open." : describeError(e)); }
    })();
    return () => { live = false; void doc?.loadingTask.destroy(); worker.terminate(); };
  }, [id, dir]);

  useEffect(() => {
    if (!root) return;
    const o = new ResizeObserver(() => setFit(root.clientWidth));
    o.observe(root);
    return () => o.disconnect();
  }, [root]);

  // A zoom or a turn of the phone keeps the same spot in view.
  const spot = useRef({ y: 0, x: 0 });
  const width = Math.round(fit * zoom);
  useLayoutEffect(() => {
    const s = scroll.current;
    if (s) { s.scrollTop = spot.current.y * s.scrollHeight; s.scrollLeft = spot.current.x * s.scrollWidth - s.clientWidth / 2; }
  }, [width]);
  const setTo = (z: number) => {
    const s = scroll.current;
    // From the whole page, zoom to where the lines start (past the margin); after that, around what he is looking at.
    if (s) spot.current = { y: s.scrollTop / s.scrollHeight, x: zoom === 1 ? 0.06 + 0.5 / z : (s.scrollLeft + s.clientWidth / 2) / s.scrollWidth };
    setZoom(z);
  };
  const onScroll = () => {
    const s = scroll.current;
    if (!s) return;
    spot.current = { y: s.scrollTop / s.scrollHeight, x: (s.scrollLeft + s.clientWidth / 2) / s.scrollWidth };
    const mid = s.getBoundingClientRect().top + s.clientHeight / 2;
    const seen = [...s.querySelectorAll<HTMLElement>("[data-page]")].filter((p) => p.getBoundingClientRect().top <= mid).pop();
    if (seen) setAt(Number(seen.dataset.page));
  };
  const step = (by: number) => setTo(ZOOMS[Math.max(0, Math.min(ZOOMS.length - 1, ZOOMS.indexOf(zoom) + by))]);

  return createPortal(
    <div className="reader" role="dialog" aria-modal="true" aria-label={title}>
      <div className="reader-top">
        <button onClick={() => window.history.back()} aria-label="Close">✕</button>
        <div className="reader-t"><b>{title}</b>{pdf ? <span>{at} of {pdf.numPages}</span> : null}</div>
        <button disabled={zoom === ZOOMS[0]} onClick={() => step(-1)} aria-label="Zoom out">−</button>
        <button disabled={zoom === ZOOMS[ZOOMS.length - 1]} onClick={() => step(1)} aria-label="Zoom in">+</button>
      </div>
      <div className="reader-scroll" ref={(el) => { scroll.current = el; setRoot(el); }} onScroll={onScroll} onDoubleClick={() => setTo(zoom === 1 ? 2 : 1)}>
        {err ? <div className="err reader-msg">{err}</div> : !pdf ? <div className="empty">Loading…</div> : null}
        {pdf && root && width ? Array.from({ length: pdf.numPages }, (_, i) => <Page key={i} pdf={pdf} n={i + 1} width={width} ratio={ratio} root={root} />) : null}
        {pdf || err ? <div className="reader-end">{children}</div> : null}
      </div>
    </div>, document.body);
}
