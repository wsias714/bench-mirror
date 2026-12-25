/** The days Later offers for a row that may wait until `max` (its due date): tomorrow, the weekend, or a date he picks. */
export interface LaterDay { label: string; until: string }
const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const plus = (d: Date, n: number) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);

export function laterDays(max: string | undefined, now = new Date()): { days: LaterDay[]; min: string; max: string } | null {
  const min = iso(plus(now, 1));
  if (!max || max < min) return null;
  const sat = iso(plus(now, (6 - now.getDay()) || 7));
  const days = [{ label: sat === min ? "Tomorrow, Sat" : "Tomorrow", until: min }];
  if (sat !== min && sat <= max) days.push({ label: now.getDay() === 6 || now.getDay() === 0 ? "Next Saturday" : "This weekend", until: sat });
  return { days, min, max };
}
