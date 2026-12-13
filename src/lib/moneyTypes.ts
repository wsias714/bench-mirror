// Inbox payload contract retained for Bench to typecheck plan update requests.
export interface PlanItem { id: number; name: string; amt: number; m: number; on: boolean; ym?: string }

export interface PlanState {
  version: number;                     // bumped by every save; an edit based on an older one is refused
  updated_at: string;
  target: number;                      // savings-rate target, percent of after-tax income
  plans: PlanItem[];
  next_id: number;
  names: [string, string];             // the two raters, display only
  ratings: Record<string, [number, number]>;   // line key -> [a, b], 0 to 5
  later: [number, number];             // security and freedom later, 0 to 5
  now: Record<string, number>;         // typed "spent now" overrides per line key; absent = from the data
  budgets: Record<string, number>;     // typed budgets per line key; absent = the fair middle
  min_save: number;                    // never save less than, percent
  lens: boolean;                       // long-term habit lens
  use: boolean;                        // feed the budgets into Spend, Overview and Outlook
  mix_targets: Record<string, number>; // asset class name -> target percent
  deferral_pct: 0 | 10 | 25 | 50;      // deferred comp what-if on bonus
  // Assumptions added 12-06. Optional: an older file does not carry them.
  drift_pts?: number;                  // points an asset class may sit off its target before it is flagged (1-50)
  cash_pct?: number;                   // percent of an account in cash before it is flagged as idle (1-100)
  floor_pct?: number;                  // Balance never takes a line below this percent of what it is now (0-100)
  usual_pct?: number;                  // percent over or under usual before 30-day spending is called out (5-100)
}
