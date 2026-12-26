/* The Projects screen's numbers (Wade 2026-12-26: "horizontal cards that focus on the given space and then ... visual cards
   on status as you go down noting the open items"). Areas and each project's open list come from Bench (src/overview.py). */
export interface Item { text: string; yours: boolean }
export interface AreaIn { name: string; quiet: string[]; projects?: { key: string; label?: string; next: string; stale: boolean; items?: Item[] }[] }
export interface LiveThread { title: string; project: string; status: string; needs_you: boolean; area?: string }
export type Tone = "you" | "open" | "clear" | "stale";
export interface ProjectCard { key: string; label: string; stale: boolean; items: Item[]; yours: number; threads: LiveThread[]; tone: Tone; pill: string }
export interface Area { name: string; cards: ProjectCard[]; loose: LiveThread[]; quiet: string[]; open: number; yours: number; asks: boolean; tone: Tone; foot: string }

export function areaModels(areas: AreaIn[], threads: LiveThread[]): Area[] {
  return areas.map((a) => {
    const here = threads.filter((t) => t.area === a.name);
    const cards = (a.projects ?? []).map((p): ProjectCard => {
      // A snapshot from before the full lists carries only the next step.
      const items = [...(p.items ?? (p.next ? [{ text: p.next, yours: /^Wade\b/.test(p.next) }] : []))].sort((x, y) => Number(y.yours) - Number(x.yours));
      const mine = here.filter((t) => p.key && t.project === p.key);
      const yours = items.filter((i) => i.yours).length, asks = mine.some((t) => t.needs_you);
      const tone: Tone = p.stale ? "stale" : yours || asks ? "you" : items.length || mine.length ? "open" : "clear";
      const pill = p.stale ? "Page out of date" : yours ? `Your move · ${yours}` : asks ? "A thread asks you" : items.length ? "No move from you" : "Threads only";
      return { key: p.key, label: p.label || p.key || "Project", stale: p.stale, items, yours, threads: mine, tone, pill };
    }).sort((x, y) => y.yours - x.yours || Number(y.tone === "you") - Number(x.tone === "you") || y.items.length - x.items.length);
    const loose = here.filter((t) => !cards.some((c) => c.threads.includes(t)));
    const open = cards.reduce((n, c) => n + c.items.length, 0), yours = cards.reduce((n, c) => n + c.yours, 0);
    const asks = here.some((t) => t.needs_you);
    return { name: a.name, cards, loose, quiet: a.quiet, open, yours, asks, tone: yours || asks ? "you" : open ? "open" : "clear",
      foot: yours ? `${yours} on you` : asks ? "a thread asks you" : open ? "nothing on you" : "all clear" } as Area;
  }).sort((x, y) => y.yours - x.yours || y.open - x.open);
}
