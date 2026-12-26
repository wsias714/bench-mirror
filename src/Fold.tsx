import { useState } from "react";
import type { ReactNode } from "react";
import type { Mark } from "./lib/status.ts";

/** One line that opens in place. */
export default function Fold({ title, right, open, mark, children }: { title: string; right?: string; open?: boolean; mark?: Mark; children: ReactNode }) {
  const [start] = useState(open);                 // only the starting state: a refresh never closes what he opened
  return (
    <details className={mark?.tone ? `fold tone-${mark.tone}` : "fold"} ref={(el) => { if (el && start && !el.dataset.set) { el.dataset.set = "1"; el.open = true; } }}>
      <summary><span className="fold-t">{title}</span>{mark?.tag ? <span className="tag">{mark.tag}</span> : right ? <span className="fold-r">{right}</span> : null}</summary>
      <div className="fold-b">{children}</div>
    </details>
  );
}
