// Everything ypod keeps is in this browser's local storage under three keys:
//   ypod          sources, which one is chosen, pool health, settings (changes rarely, under a lock)
//   ypod-pos      where each video was left, by video id (written every few seconds)
//   ypod-session  the queue to continue from
// Reads never throw: damaged or missing data is the default.

const KEY = "ypod";
const POS = "ypod-pos";
const SESSION = "ypod-session";
const MAX_POSITIONS = 300;

const blank = () => ({
  v: 1,
  selected: "public",
  sources: [],
  pool: null,
  bad: {},
  good: null,
  rate: 1,
  tipDismissed: false,
});

const storage = () => {
  try {
    return globalThis.localStorage ?? null;
  } catch {
    return null;
  }
};

function read(key) {
  try {
    const text = storage()?.getItem(key);
    return text ? JSON.parse(text) : null;
  } catch {
    return null;
  }
}

function write(key, value) {
  try {
    storage()?.setItem(key, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}

const isSource = (s) =>
  s &&
  typeof s.id === "string" &&
  (s.type === "relay" || s.type === "invidious") &&
  typeof s.origin === "string" &&
  typeof s.label === "string";

/** Whether the browser lets the page keep anything at all. */
export function available() {
  try {
    const s = storage();
    if (!s) return false;
    s.setItem("ypod-probe", "1");
    s.removeItem("ypod-probe");
    return true;
  } catch {
    return false;
  }
}

/** The saved settings, with anything malformed dropped. */
export function load() {
  const raw = read(KEY);
  const base = blank();
  if (!raw || typeof raw !== "object") return base;
  return {
    ...base,
    selected: typeof raw.selected === "string" ? raw.selected : base.selected,
    sources: Array.isArray(raw.sources) ? raw.sources.filter(isSource) : [],
    pool:
      raw.pool && Array.isArray(raw.pool.list) && typeof raw.pool.ts === "number" ? raw.pool : null,
    bad: raw.bad && typeof raw.bad === "object" ? raw.bad : {},
    good: typeof raw.good === "string" ? raw.good : null,
    rate: typeof raw.rate === "number" ? raw.rate : 1,
    tipDismissed: raw.tipDismissed === true,
  };
}

/**
 * Changes the saved settings: `fn` gets the current ones and returns the new ones. Web Locks keep two
 * tabs from overwriting each other.
 */
export async function update(fn) {
  const run = () => {
    const next = fn(load());
    write(KEY, next);
    return next;
  };
  const locks = globalThis.navigator?.locks;
  return locks ? locks.request("ypod-store", run) : run();
}

/** Same as `update`, without waiting: for health marks written in the middle of a request. */
export function updateNow(fn) {
  const next = fn(load());
  write(KEY, next);
  return next;
}

export function position(id) {
  const entry = read(POS)?.[id];
  return Array.isArray(entry) && typeof entry[0] === "number" ? entry[0] : 0;
}

export function savePosition(id, seconds) {
  const all = read(POS) ?? {};
  all[id] = [Math.floor(seconds), Date.now()];
  const ids = Object.keys(all);
  if (ids.length > MAX_POSITIONS) {
    ids
      .sort((a, b) => all[a][1] - all[b][1])
      .slice(0, ids.length - MAX_POSITIONS)
      .forEach((old) => {
        delete all[old];
      });
  }
  write(POS, all);
}

export function session() {
  const s = read(SESSION);
  return s && Array.isArray(s.queue) && s.queue[s.idx]?.id ? s : null;
}

export function saveSession(value) {
  write(SESSION, value);
}

export function clearAll() {
  for (const key of [KEY, POS, SESSION]) {
    try {
      storage()?.removeItem(key);
    } catch {
      // nothing to clear
    }
  }
}
