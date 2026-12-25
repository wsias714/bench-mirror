import { useState } from "react";
import type { ReactNode } from "react";

/** One line that opens in place. */
export default function Fold({ title, right, open, children }: { title: string; right?: string; open?: boolean; children: ReactNode }) {
  const [start] = useState(open);                 // only the starting state: a refresh never closes what he opened
  return (
    <details className="fold" ref={(el) => { if (el && start && !el.dataset.set) { el.dataset.set = "1"; el.open = true; } }}>
      <summary><span className="fold-t">{title}</span>{right ? <span className="fold-r">{right}</span> : null}</summary>
      <div className="fold-b">{children}</div>
    </details>
  );
}
