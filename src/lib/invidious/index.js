import { expiryOf } from "../audio-url.js";
import { getJson } from "../http.js";
import {
  allSourcesDown,
  emptyList,
  noAudio,
  noChannel,
  notFound,
  Problem,
  unsupportedServer,
} from "../problem.js";
import * as store from "../store.js";

// Invidious servers: public ones that happen to allow browser access, found through the project's
// directory, with health remembered and failover; or one server the person names. Both answer the
// same API. Public servers go offline often and YouTube keeps blocking them, so this backend is
// best effort. See docs/research/probing-2026-11-09.md.

export const DIRECTORY = "https://api.invidious.io/instances.json";
export const DEFAULT_SERVERS = ["https://yt.chocolatemoo53.com"];
const HEALTH_VIDEO = "dQw4w9WgXcQ"; // a long-lived public video, looked up to see that a server really answers
const POOL_TTL = 6 * 3600e3;
const BAD_FOR = 10 * 60e3;

const norm = (u) => String(u).trim().replace(/\/$/u, "");

/** Servers from the directory that offer the API with CORS. Remembered for six hours. */
export async function discover(force = false) {
  const cached = store.load().pool;
  if (!force && cached && Date.now() - cached.ts < POOL_TTL) return cached.list;
  try {
    const response = await fetch(DIRECTORY, {
      signal: AbortSignal.timeout(6000),
      credentials: "omit",
      referrerPolicy: "no-referrer",
    });
    const directory = await response.json();
    const list = directory
      .filter(([, info]) => info?.api && info.cors && info.type === "https")
      .map(([host]) => `https://${host}`);
    store.updateNow((s) => ({ ...s, pool: { ts: Date.now(), list } }));
    return list;
  } catch {
    return cached ? cached.list : [];
  }
}

function recentlyBad() {
  const { bad } = store.load();
  const now = Date.now();
  return Object.fromEntries(Object.entries(bad).filter(([, at]) => now - at < BAD_FOR));
}

export const markBad = (origin) =>
  store.updateNow((s) => ({ ...s, bad: { ...recentlyBad(), [norm(origin)]: Date.now() } }));

const markGood = (origin) =>
  store.updateNow((s) => {
    const bad = recentlyBad();
    delete bad[norm(origin)];
    return { ...s, bad, good: norm(origin) };
  });

/**
 * Servers to try, best first: the last one that worked, then unhealthy ones, then those the caller
 * excludes (a stream that just failed). Nothing is left out, so a lone server is still tried again.
 */
export async function serverOrder(source, exclude = []) {
  if (!source.pool) return [norm(source.origin)];
  const all = [...new Set([...(await discover()), ...DEFAULT_SERVERS].map(norm))];
  const bad = recentlyBad();
  const { good } = store.load();
  const ranked = [
    ...all.filter((origin) => !bad[origin]).sort((a, b) => (b === good) - (a === good)),
    ...all.filter((origin) => bad[origin]),
  ];
  const skip = exclude.map(norm);
  return [...ranked.filter((o) => !skip.includes(o)), ...ranked.filter((o) => skip.includes(o))];
}

// What a server says when the thing asked for is gone, as against the server itself failing.
const GONE =
  /unavailable|private|not found|does not exist|doesn't exist|deleted|removed|terminated|age.restricted|members.only/iu;
const MAX_TRIES = 4; // servers tried for one request: a long list must not mean minutes of "Loading…"

async function api(source, path, exclude = []) {
  const order = (await serverOrder(source, exclude)).slice(0, MAX_TRIES);
  let last;
  for (const base of order) {
    try {
      const json = await getJson(`${base}/api/v1${path}`, { timeout: 12000 });
      if (json?.error) {
        // A video that is gone is the same answer from every server: say so, and leave the servers alone.
        if (GONE.test(String(json.error))) throw notFound(String(json.error));
        throw new Error(String(json.error));
      }
      markGood(base);
      return { json, base };
    } catch (error) {
      if (error?.name === "AbortError" || error?.code === "not-found") throw error;
      if (error instanceof Problem && [404, 410].includes(error.status))
        throw notFound(error.detail);
      markBad(base);
      last = error;
    }
  }
  if (!source.pool && last instanceof Problem) throw last;
  throw allSourcesDown(last?.detail || last?.message);
}

const toItems = (videos) =>
  (videos ?? [])
    .filter((v) => v?.videoId)
    .map((v) => ({
      id: v.videoId,
      title: v.title ?? "",
      author: v.author ?? "",
      duration: Number(v.lengthSeconds) || 0,
    }));

export const invidious = {
  /** A video's metadata and a playable audio address. iOS plays AAC in MP4, not WebM/Opus. */
  async resolve(source, id, { exclude = [] } = {}) {
    const { json, base } = await api(
      source,
      `/videos/${encodeURIComponent(id)}?local=true`,
      exclude,
    );
    const audio = (json.adaptiveFormats ?? []).filter((f) =>
      (f.type ?? "").startsWith("audio/mp4"),
    );
    const format =
      audio.find((f) => String(f.itag) === "140") ??
      [...audio].sort((a, b) => b.bitrate - a.bitrate)[0];
    if (!format?.url) throw noAudio();
    return {
      id,
      title: json.title ?? "",
      author: json.author ?? "",
      duration: Number(json.lengthSeconds) || 0,
      channelId: typeof json.authorId === "string" ? json.authorId : "",
      audioUrl: format.url,
      expires: expiryOf(format.url),
      server: base,
    };
  },

  async list(source, parsed) {
    if (parsed.list) {
      const { json } = await api(source, `/playlists/${encodeURIComponent(parsed.list)}`);
      const items = toItems(json.videos);
      if (!items.length) throw emptyList();
      return { title: json.title ?? "Playlist", items };
    }
    // A channel named by its id needs no lookup; a handle is resolved to one first.
    let ucid = /^channel\/(UC[\w-]+)$/u.exec(parsed.channel)?.[1];
    if (!ucid) {
      try {
        const { json } = await api(
          source,
          `/resolveurl?url=${encodeURIComponent(`https://www.youtube.com/${parsed.channel}`)}`,
        );
        ucid = json.ucid ?? json.browseId;
      } catch (error) {
        if (error instanceof Problem && error.code !== "all-down") throw noChannel(error.detail);
        throw error;
      }
    }
    if (!ucid) throw noChannel();
    const { json } = await api(source, `/channels/${encodeURIComponent(ucid)}/videos`);
    const items = toItems(json.videos ?? json);
    if (!items.length) throw emptyList();
    return { title: parsed.channel.replace(/^channel\//u, ""), items };
  },

  /** Whether this source can serve right now. The public pool is fine when any one server answers. */
  async health(source) {
    const origins = source.pool
      ? [...new Set([...(await discover(true)), ...DEFAULT_SERVERS].map(norm))]
      : [norm(source.origin)];
    const results = await Promise.all(
      origins.map(async (origin) => {
        try {
          // A stats page that answers proves little: some servers serve it and refuse everything else. Look
          // up a real video, the thing the person will ask for.
          await getJson(`${origin}/api/v1/stats`, { timeout: 8000 });
          const found = await getJson(`${origin}/api/v1/videos/${HEALTH_VIDEO}?fields=title`, {
            timeout: 12000,
          });
          if (!found?.title) throw new Error("no title in a video lookup");
          markGood(origin);
          return true;
        } catch {
          markBad(origin);
          return false;
        }
      }),
    );
    const working = results.filter(Boolean).length;
    return working
      ? { ok: true, note: source.pool ? `${working} of ${results.length} servers answer` : "" }
      : { ok: false, note: "No server could look up a video" };
  },

  /** The server's own answer to /api/v1/stats, when it is an Invidious server. */
  async probe(origin) {
    const stats = await getJson(`${origin}/api/v1/stats`, { timeout: 8000 });
    if (!stats || typeof stats !== "object" || (!stats.software && !stats.version)) {
      throw unsupportedServer("/api/v1/stats did not look like Invidious");
    }
    return true;
  },

  /** What a failing stream says about its server. */
  mediaFailed(_source, resolved) {
    if (resolved?.server) markBad(resolved.server);
    return resolved?.server ? [resolved.server] : [];
  },
};
