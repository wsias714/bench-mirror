/* An update published while the app is open removes the files the old copy still loads on demand ("Importing a module
   script failed", 2026-12-26). Reload once to get the new copy; a second failure within a minute is a real one. */
export interface FreshEnv { now: () => number; get: () => string | null; set: (v: string) => void; reload: () => void }
const KEY = "bm-reload-at";
const browser: FreshEnv = {
  now: Date.now, get: () => sessionStorage.getItem(KEY), set: (v) => sessionStorage.setItem(KEY, v), reload: () => window.location.reload(),
};

export function freshOnFail<T>(load: () => Promise<T>, env: FreshEnv = browser): Promise<T> {
  return load().catch((e: unknown) => {
    if (env.now() - Number(env.get() || 0) < 60_000) throw e;
    env.set(String(env.now()));
    env.reload();
    return new Promise<T>(() => {});        // the page is going away: show "Loading…" until it does
  });
}
