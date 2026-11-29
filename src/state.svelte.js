// Reactive state and every action that changes it. Components read `app` and call these functions;
// nothing here knows a protocol (src/lib/sources.js is the seam) and nothing in src/lib/ touches
// the page, except the one <audio> element this file drives.

import { tick } from "svelte";
import { fresh } from "./lib/audio-url.js";
import {
  asProblem,
  badLink,
  emptyList,
  notYouTube,
  offline,
  Problem,
  sourceGone,
  storageBlocked,
  tapToPlay,
  unauthorized,
} from "./lib/problem.js";
import { setRequestSignal } from "./lib/signal.js";
import { allSources, backendFor, detect, findSource, makeSource, PUBLIC } from "./lib/sources.js";
import * as store from "./lib/store.js";
import { clock, httpsUrl, normalizeLink, parseYouTube, sharedLink } from "./lib/url.js";

export const RATES = [1, 1.25, 1.5, 1.75, 2, 2.5, 3];
const REFRESH_AFTER = 3600e3;
const RETRIES = 3;

export const app = $state({
  ready: false,
  storageOk: true,
  sources: [], // saved sources; the built-in public one is always there too
  selected: "public",
  health: {}, // source id -> { ok, note, at } for the built-in source (saved ones keep theirs)
  input: "",
  focusPaste: false,
  target: null, // the loaded link: { kind, parsed, title, author, duration, count, items, t }
  queue: [],
  idx: -1,
  finished: false, // the queue ran out: it counts as empty, and pausing must not save it again
  title: "",
  author: "",
  playing: false,
  loading: false,
  buffering: false,
  elapsed: 0,
  duration: 0,
  rate: 1,
  status: "",
  problem: null,
  busy: false,
  slow: false,
  resume: null, // { title, left }
  tip: false,
  sourcesOpen: false,
});

let playToken = 0;
let retried = 0;
let failed = [];
let knownDuration = 0;
let lastSave = 0;
let controller = null;
let slowTimer = 0;

const audio = () => document.getElementById("audio");
const SILENT = () => new URL("silent.wav", document.baseURI).href;
const isSilent = () => audio().src === SILENT();

export const currentSource = () => findSource(app.sources, app.selected) ?? PUBLIC;
export const sourceList = () => allSources(app.sources);
export const current = () => app.queue[app.idx] ?? null;

let sayTimer = 0;
/**
 * What the status pill says. Progress ("Loading…", "Buffering…") stays until something replaces it; a
 * result ("Loaded…", "Added to the queue.") is shown for a few seconds and goes.
 */
function say(status) {
  app.status = status;
  clearTimeout(sayTimer);
  if (status && !status.endsWith("…")) {
    sayTimer = setTimeout(() => {
      if (app.status === status) app.status = "";
    }, 4500);
  }
}

// ---------------------------------------------------------------- tasks

/** Runs a read-only request with the busy state, the slow notice and a way to cancel. */
async function runTask(work) {
  controller?.abort();
  // This task's own controller: a later task replaces `controller`, and must not be mistaken for this one.
  const mine = new AbortController();
  controller = mine;
  setRequestSignal(mine.signal);
  app.busy = true;
  app.slow = false;
  app.problem = null;
  clearTimeout(slowTimer);
  slowTimer = setTimeout(() => {
    app.slow = true;
  }, 6000);
  try {
    return await work();
  } catch (error) {
    if (mine.signal.aborted) {
      if (controller === mine) say("Cancelled."); // replaced by a newer task: it speaks for itself
    } else app.problem = asProblem(error);
    return undefined;
  } finally {
    // Only the newest task ends the busy state; an older one finishing late must not.
    if (controller === mine) {
      clearTimeout(slowTimer);
      setRequestSignal(null);
      app.busy = false;
      app.slow = false;
    }
  }
}

export function cancel() {
  controller?.abort();
  focus("[data-action=load]");
}

/** Moves focus once the page has drawn what it just changed, so keyboard and screen reader users aren't left on <body>. */
async function focus(selector) {
  await tick();
  document.querySelector(selector)?.focus();
}

// ---------------------------------------------------------------- loading a link

/** Reads a link and shows what it is, ready to play. Nothing plays until a button is pressed. */
export async function loadLink(raw = app.input) {
  const text = normalizeLink(raw);
  app.status = "";
  app.target = null;
  if (!httpsUrl(text)) {
    app.problem = badLink();
    return;
  }
  const parsed = parseYouTube(text);
  if (!parsed) {
    app.problem = notYouTube();
    return;
  }
  if (navigator.onLine === false) {
    app.problem = offline();
    return;
  }
  app.input = text;
  say("Loading…");
  await runTask(async () => {
    const source = currentSource();
    const backend = backendFor(source);
    if (!backend) throw sourceGone();
    const video = async () => {
      const resolved = await backend.resolve(source, parsed.id);
      return {
        kind: "video",
        parsed,
        title: resolved.title,
        author: resolved.author,
        duration: resolved.duration,
        channelId: resolved.channelId,
        t: parsed.t ?? 0,
        items: [
          {
            id: parsed.id,
            title: resolved.title,
            author: resolved.author,
            duration: resolved.duration,
            channelId: resolved.channelId,
            resolved,
          },
        ],
      };
    };
    if (parsed.kind === "video") {
      app.target = await video();
      announce();
      return;
    }
    let found;
    try {
      found = await backend.list(source, parsed);
    } catch (error) {
      // A video inside a playlist still plays on its own when the playlist can't be read.
      if (parsed.kind === "video+list") {
        app.target = await video();
        announce();
        return;
      }
      throw error;
    }
    let items = found.items;
    if (parsed.kind === "video+list") {
      const at = items.findIndex((i) => i.id === parsed.id);
      if (at > 0) items = items.slice(at);
    }
    if (!items.length) throw emptyList();
    app.target = {
      kind: parsed.kind === "channel" ? "channel" : "playlist",
      parsed,
      title: found.title,
      author: "",
      duration: 0,
      count: items.length,
      t: parsed.kind === "video+list" ? (parsed.t ?? 0) : 0,
      items,
    };
    announce();
  });
  if (app.problem) say("");
}

/** What a screen reader hears when a link has been read; the card itself takes focus. */
function announce() {
  const t = app.target;
  say(
    t.kind === "video"
      ? `Loaded ${t.title}${t.author ? ` by ${t.author}` : ""}.`
      : t.browse
        ? `${t.title}, ${t.count} videos.`
        : `Loaded ${t.kind} ${t.title}, ${t.count} videos.`,
  );
}

/** Shows a channel's recent videos to choose from: "More from" the video that is loaded or playing. */
export async function browseChannel(channelId, name) {
  if (!channelId) return;
  app.status = "";
  say("Loading…");
  await runTask(async () => {
    const source = currentSource();
    const backend = backendFor(source);
    if (!backend) throw sourceGone();
    const found = await backend.list(source, { kind: "channel", channel: `channel/${channelId}` });
    app.target = {
      kind: "channel",
      parsed: { kind: "channel", channel: `channel/${channelId}` },
      title: `Recent from ${name || found.title}`,
      browse: true,
      author: name || "",
      duration: 0,
      count: found.items.length,
      t: 0,
      items: found.items.map((i) => ({ ...i, author: i.author || name || "" })),
    };
    announce();
  });
  if (app.problem) say("");
}

export function clearTarget() {
  app.target = null;
  app.problem = null;
  app.status = "";
}

// ---------------------------------------------------------------- the queue and playback

const plain = (item) => ({
  id: item.id,
  title: item.title,
  author: item.author,
  duration: item.duration,
  channelId: item.channelId,
});

function saveSession() {
  const item = current();
  if (app.finished || !item || item.local) return;
  store.savePosition(item.id, audio().currentTime);
  store.saveSession({
    queue: app.queue.filter((q) => !q.local).map(plain),
    idx: app.queue.filter((q) => !q.local).findIndex((q) => q.id === item.id),
    savedAt: Date.now(),
    dur: duration(),
    input: app.input,
  });
}

/** Play the loaded link now (replacing the queue), play it next, or add it to the end. */
export function playTarget(mode = "now", from = 0) {
  const target = app.target;
  if (!target) return;
  // `from` starts a list at the item the person picked; what follows it stays queued.
  const items = target.items.slice(from).map((i) => ({ ...i }));
  // A queue that ran out is an empty one: there is nothing to wait behind.
  if (mode === "now" || app.queue.length === 0 || app.finished) {
    // Only starting something takes the audio element for the silent unlock. Queueing behind what is playing
    // must leave it alone: it would swap the track for the silent clip.
    unlock();
    app.queue = items;
    app.idx = -1;
    retried = 0;
    app.target = null;
    app.input = "";
    startIndex(0, from === 0 ? target.t || 0 : 0);
    focus("[data-action=toggle]");
    return;
  }
  if (mode === "next") app.queue.splice(app.idx + 1, 0, ...items);
  else app.queue.push(...items);
  say(
    `${items.length === 1 ? `"${items[0].title || "Video"}"` : `${items.length} videos`} ${
      mode === "next" ? "will play next." : "added to the queue."
    }`,
  );
  app.target = null;
  app.input = "";
  saveSession();
  focus("[data-action=toggle]");
}

/** Play audio files from this device (they can't be resumed after a reload). */
export function playFiles(files) {
  const list = [...files].filter(
    (f) => f.type.startsWith("audio/") || /\.(mp3|m4a|aac|wav|ogg|opus|flac)$/iu.test(f.name),
  );
  if (!list.length) return;
  unlock();
  app.queue = list.map((file) => ({
    id: `file:${file.name}:${file.size}`,
    title: file.name.replace(/\.[^.]+$/u, ""),
    author: "This device",
    duration: 0,
    local: true,
    resolved: {
      audioUrl: URL.createObjectURL(file),
      expires: Number.POSITIVE_INFINITY,
      server: null,
    },
  }));
  app.idx = -1;
  app.target = null;
  startIndex(0, 0);
}

function unlock() {
  const el = audio();
  el.src = SILENT();
  el.play().catch(() => {});
}

async function startIndex(i, startAt = 0, fromError = false) {
  if (i < 0 || i >= app.queue.length) {
    if (i >= app.queue.length) {
      app.finished = true;
      audio().pause();
      if (current()) store.savePosition(current().id, 0); // skipped past the end: next time it starts again
      app.playing = false;
      app.loading = false;
      app.buffering = false;
      store.saveSession(null);
      say("Finished. Nothing more in the queue.");
    }
    return;
  }
  const token = ++playToken;
  app.finished = false;
  if (!fromError) failed = [];
  app.idx = i;
  app.problem = null;
  app.resume = null;
  const item = app.queue[i];
  app.title = item.title || item.id;
  app.author = item.author || "";
  knownDuration = item.duration || 0;
  app.elapsed = 0;
  app.duration = knownDuration;
  const start = startAt || (fromError ? 0 : store.position(item.id));
  say(!startAt && !fromError && start > 5 ? `Resumed at ${clock(start)}` : "Loading…");
  app.loading = true;
  try {
    let resolved = item.resolved;
    if (fromError || !fresh(resolved)) {
      const source = currentSource();
      const backend = backendFor(source);
      if (!backend) throw sourceGone();
      resolved = await backend.resolve(source, item.id, { exclude: failed });
      if (token !== playToken) return;
      item.resolved = resolved;
      item.title = resolved.title || item.title;
      item.author = resolved.author || item.author;
      item.duration = resolved.duration || item.duration;
      item.channelId = resolved.channelId || item.channelId;
    }
    app.title = item.title || item.id;
    app.author = item.author || "";
    knownDuration = item.duration || 0;
    setMediaSession(item);
    await begin(resolved.audioUrl, start);
    if (token === playToken && !app.status.startsWith("Resumed")) say("");
  } catch (error) {
    if (token === playToken) {
      app.problem = error?.name === "NotAllowedError" ? tapToPlay() : asProblem(error);
      // The queue may have been edited since: restart the item that is current now, not the old index.
      app.problem.again = () => {
        if (!app.queue.length) return;
        unlock();
        startIndex(Math.min(Math.max(app.idx, 0), app.queue.length - 1), start, true);
      };
      app.playing = false;
      app.buffering = false;
      say("");
    }
  } finally {
    if (token === playToken) app.loading = false;
  }
}

async function begin(url, start) {
  const el = audio();
  el.src = url;
  const onMeta = () => {
    if (isSilent()) return;
    el.removeEventListener("loadedmetadata", onMeta);
    if (start) el.currentTime = start;
  };
  el.addEventListener("loadedmetadata", onMeta);
  await el.play();
}

/**
 * Looks the next item up while this one plays, so moving on (the track ending, with the screen locked)
 * needs no request. A failure is silent: it is looked up again when it is needed.
 */
async function prefetchNext() {
  const next = app.queue[app.idx + 1];
  if (!next || next.local || fresh(next.resolved) || next.prefetching) return;
  const source = currentSource();
  const backend = backendFor(source);
  if (!backend) return;
  next.prefetching = true;
  try {
    const resolved = await backend.resolve(source, next.id);
    if (app.queue.includes(next)) {
      next.resolved = resolved;
      next.title = resolved.title || next.title;
      next.author = resolved.author || next.author;
      next.duration = resolved.duration || next.duration;
      next.channelId = resolved.channelId || next.channelId;
    }
  } catch {
    // nothing to do now; it is looked up when it is its turn
  } finally {
    next.prefetching = false;
  }
}

export function retry() {
  const again = app.problem?.again;
  if (again) again();
  else if (app.input) loadLink();
}

function duration() {
  const el = audio();
  const d = el.duration;
  const k = knownDuration;
  if (k && (!Number.isFinite(d) || Math.abs(d - k) / k > 0.05)) return k;
  return Number.isFinite(d) ? d : 0;
}

export function togglePlay() {
  const el = audio();
  if (app.finished && app.queue.length) {
    unlock();
    startIndex(Math.max(app.idx, 0));
    return;
  }
  if (el.paused)
    el.play().catch((e) => {
      app.problem = asProblem(e);
    });
  else el.pause();
}
export const skip = (seconds) => {
  const el = audio();
  el.currentTime = Math.max(
    0,
    Math.min(duration() || Number.POSITIVE_INFINITY, el.currentTime + seconds),
  );
};
export const seek = (seconds) => {
  audio().currentTime = seconds;
  app.elapsed = seconds;
};
export function previous() {
  if (audio().currentTime > 5 || app.idx <= 0) seek(0);
  else startIndex(app.idx - 1);
}
export const next = () => startIndex(app.idx + 1);
export const playAt = (i) => {
  unlock();
  startIndex(i);
};

export function setRate(rate) {
  app.rate = RATES.includes(rate) ? rate : 1;
  audio().playbackRate = app.rate;
  store.update((s) => ({ ...s, rate: app.rate }));
}

/** Takes an item out of the queue (never the one playing). */
export function removeFromQueue(i) {
  if (i === app.idx || i < 0 || i >= app.queue.length) return;
  app.queue.splice(i, 1);
  if (i < app.idx) app.idx -= 1;
  saveSession();
  say("Removed from the queue.");
}

/** Drops everything after the item playing. */
export function clearUpcoming() {
  if (app.idx < 0 || app.idx >= app.queue.length - 1) return;
  app.queue.splice(app.idx + 1);
  saveSession();
  say("Cleared what was up next.");
}

function setMediaSession(item) {
  if (!("mediaSession" in navigator)) return;
  // No thumbnail: it would come from the source's server. The app's own icon keeps the lock screen from looking empty.
  navigator.mediaSession.metadata = new MediaMetadata({
    title: item.title,
    artist: item.author,
    artwork: [
      { src: new URL("icon-512.png", document.baseURI).href, sizes: "512x512", type: "image/png" },
    ],
  });
  const handler = (action, fn) => {
    try {
      navigator.mediaSession.setActionHandler(action, fn);
    } catch {
      // this browser lacks the action
    }
  };
  handler("play", () => audio().play());
  handler("pause", () => audio().pause());
  handler("seekbackward", () => skip(-15));
  handler("seekforward", () => skip(30));
  handler("seekto", (d) => seek(d.seekTime));
  handler("previoustrack", previous);
  handler("nexttrack", next);
}

function positionState() {
  const el = audio();
  if (!("mediaSession" in navigator) || duration() <= 0) return;
  try {
    navigator.mediaSession.setPositionState({
      duration: duration(),
      position: Math.min(el.currentTime, duration()),
      playbackRate: el.playbackRate,
    });
  } catch {
    // an inconsistent state is ignored
  }
}

/** Wires the <audio> element's events to the state. Call once, after the page exists. */
export function initPlayer() {
  const el = audio();
  el.preservesPitch = true;
  el.webkitPreservesPitch = true;
  el.playbackRate = app.rate;
  const real = () => !isSilent();
  el.addEventListener("timeupdate", () => {
    if (!real()) return;
    app.elapsed = el.currentTime;
    app.duration = duration();
    if (Date.now() - lastSave > 5000) {
      lastSave = Date.now();
      saveSession();
    }
  });
  el.addEventListener("play", () => {
    if (real()) app.playing = true;
  });
  el.addEventListener("playing", () => {
    if (!real()) return;
    app.playing = true;
    app.buffering = false;
    retried = 0;
    prefetchNext();
    if (/^(Buffering|Loading|Reconnecting)/u.test(app.status)) say("");
  });
  el.addEventListener("pause", () => {
    if (!real()) return;
    app.playing = false;
    saveSession();
  });
  el.addEventListener("waiting", () => {
    if (real()) {
      app.buffering = true;
      say("Buffering…");
    }
  });
  el.addEventListener("canplay", () => {
    app.buffering = false;
  });
  el.addEventListener("loadedmetadata", () => {
    if (!real()) return;
    el.playbackRate = app.rate; // a new source can reset it
    app.duration = duration();
    positionState();
  });
  el.addEventListener("ratechange", positionState);
  el.addEventListener("seeked", positionState);
  el.addEventListener("ended", () => {
    const item = current();
    if (!real() || !item) return; // the silent clip ends at once: not an episode end
    store.savePosition(item.id, 0);
    startIndex(app.idx + 1);
  });
  el.addEventListener("error", () => {
    const item = current();
    if (!real() || !item) return;
    if (item.local) {
      app.problem = new Problem("local", "Can't play this file", "Your browser can't play it.", {
        retry: false,
      });
      return;
    }
    // The stream failed or its signed address expired: ask again, away from the server that failed.
    const source = currentSource();
    failed.push(...(backendFor(source)?.mediaFailed(source, item.resolved) ?? []));
    item.resolved = undefined;
    if (retried++ < RETRIES) {
      say("Reconnecting…");
      startIndex(app.idx, el.currentTime || 0, true);
    } else {
      app.buffering = false;
      app.loading = false;
      say("");
      app.problem = new Problem(
        "media",
        "Playback keeps failing",
        "The audio stopped and couldn't be restarted.",
        {
          steps: ["Try again, or choose another source in Settings."],
          detail: `media error ${el.error?.code ?? "?"}`,
          settings: true,
        },
      );
    }
  });
  document.addEventListener("visibilitychange", () => {
    if (document.hidden && current()) saveSession();
  });
}

// ---------------------------------------------------------------- sources

const saveSources = (fn) =>
  store.update(fn).then((s) => {
    app.sources = s.sources;
    app.selected = s.selected;
    return s;
  });

/** Asks an address what it is. A relay then needs its token before it is added. */
export const probeServer = (input) => detect(input);

/** Adds the server `found` (from probeServer), checking a relay's token first, and selects it. */
export async function addSource(found, token = "") {
  const source = makeSource(found, token.trim());
  if (source.type === "relay") {
    if (!source.token) throw unauthorized(found.origin, "No token given");
    const backend = backendFor(source);
    await backend.health(source);
  }
  source.health = { ok: true, note: "", at: Date.now() };
  await saveSources((s) => ({
    ...s,
    selected: source.id,
    sources: [...s.sources.filter((x) => x.id !== source.id), source],
  }));
  say(`Connected to ${source.label}.`);
}

export const selectSource = (id) =>
  saveSources((s) => ({ ...s, selected: findSource(s.sources, id) ? id : "public" }));

export const removeSource = (id) =>
  saveSources((s) => ({
    ...s,
    selected: s.selected === id ? "public" : s.selected,
    sources: s.sources.filter((x) => x.id !== id),
  }));

/** Checks one source and remembers how it did. A failure is a state, never an error screen. */
export async function checkSource(id) {
  const source = findSource(app.sources, id);
  const backend = backendFor(source);
  if (!backend) return;
  let health;
  try {
    const result = await backend.health(source);
    health = { ok: result.ok, note: result.note, at: Date.now() };
  } catch (error) {
    health = { ok: false, note: error?.text ?? error?.message ?? "Not responding", at: Date.now() };
  }
  if (source.pool) app.health = { ...app.health, [id]: health };
  else
    await saveSources((s) => ({
      ...s,
      sources: s.sources.map((x) => (x.id === id ? { ...x, health } : x)),
    }));
}

/** Quietly rechecks saved sources whose last check is old, once per page load. */
export function refreshSources() {
  for (const source of app.sources) {
    if (!source.health || Date.now() - source.health.at > REFRESH_AFTER) checkSource(source.id);
  }
}

// ---------------------------------------------------------------- start up

export function dismissTip() {
  app.tip = false;
  store.update((s) => ({ ...s, tipDismissed: true }));
}

export function continueListening() {
  const s = store.session();
  if (!s) return;
  unlock();
  app.queue = s.queue.map((q) => ({ ...q }));
  app.input = s.input ?? "";
  retried = 0;
  startIndex(s.idx);
}

function showResume() {
  const s = store.session();
  const item = s?.queue[s.idx];
  if (!item?.title) return;
  const pos = store.position(item.id);
  app.resume = {
    title: item.title,
    left: s.dur ? `${clock(s.dur - pos)} left` : `at ${clock(pos)}`,
  };
}

/** Reads settings, then a shared link from the address if there is one. */
export function init() {
  app.storageOk = store.available();
  if (!app.storageOk) app.problem = storageBlocked();
  const saved = store.load();
  app.sources = saved.sources;
  app.selected = findSource(saved.sources, saved.selected) ? saved.selected : "public";
  app.rate = RATES.includes(saved.rate) ? saved.rate : 1;
  const standalone =
    navigator.standalone === true || matchMedia("(display-mode: standalone)").matches;
  app.tip = /iPhone|iPad|iPod/u.test(navigator.userAgent) && !standalone && !saved.tipDismissed;
  showResume();
  window.addEventListener("storage", (event) => {
    if (event.key !== "ypod") return;
    const s = store.load();
    app.sources = s.sources;
    app.selected = findSource(s.sources, s.selected) ? s.selected : "public";
  });

  const params = new URLSearchParams(location.search);
  const link = sharedLink(params);
  const via = params.get("via");
  if (params.size) history.replaceState(null, "", location.pathname);
  app.ready = true;
  if (link) {
    app.input = link;
    loadLink(link);
  } else if (via === "shortcut-paste") {
    app.focusPaste = true;
    say("Tap Paste to open the link you copied.");
  }
  refreshSources();
}
