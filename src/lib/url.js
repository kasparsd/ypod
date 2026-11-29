const LOOPBACK = /^(localhost|127(\.\d{1,3}){3}|\[::1\])$/u;

/** A parsed URL only when it is plain HTTPS without credentials. */
export function httpsUrl(value) {
  if (typeof value !== "string" || !value) return null;
  try {
    const url = new URL(value);
    return url.protocol === "https:" && !url.username && !url.password ? url : null;
  } catch {
    return null;
  }
}

/**
 * HTTPS, or plain HTTP to this device (a relay running beside the browser). Anything else on plain
 * HTTP would be blocked as mixed content by an HTTPS page anyway.
 */
export function secureUrl(value) {
  const https = httpsUrl(value);
  if (https) return https;
  if (typeof value !== "string") return null;
  try {
    const url = new URL(value);
    return url.protocol === "http:" && LOOPBACK.test(url.hostname) && !url.username && !url.password
      ? url
      : null;
  } catch {
    return null;
  }
}

/**
 * The link a share arrived with: `url` when it is HTTPS, else the first HTTPS link inside `text`
 * (Android apps often put the link there, with words around it).
 */
export function sharedLink(params) {
  const inText = /https:\/\/\S+/u.exec(params.get("text") ?? "")?.[0];
  return httpsUrl(params.get("url"))?.href ?? httpsUrl(inText)?.href ?? null;
}

/**
 * The origin of a server named by itself: a bare domain (`relay.example.com`) or a link to its front
 * page. Anything with a user, a path or a query is not one.
 */
export function serverOrigin(value) {
  if (typeof value !== "string") return null;
  const text = value.trim();
  const named = /^https?:\/\//iu.test(text)
    ? text
    : /^[^@\s/?#:\\]+\.[^@\s/?#:\\]+(:\d+)?$/u.test(text) || /^localhost(:\d+)?$/u.test(text)
      ? `https://${text}`
      : "";
  const url = secureUrl(named);
  return url && url.pathname === "/" && !url.search && !url.hash ? url.origin : null;
}

const ID = /^[\w-]{11}$/u;
const LIST = /^[\w-]{2,80}$/u;

const YOUTUBE_HOST = /^(?:(?:www|m|music)\.)?(?:youtube\.com|youtu\.be|youtube-nocookie\.com)\//iu;

/**
 * What a person typed or pasted, as the link it holds: the first web link inside words ("Cool song
 * https://youtu.be/…"), `http` upgraded to `https`, and a YouTube address without a scheme given one.
 * Anything else comes back trimmed, for the caller to reject.
 */
export function normalizeLink(raw) {
  const text = typeof raw === "string" ? raw.trim() : "";
  const found = /https?:\/\/[^\s<>"']+/iu.exec(text)?.[0];
  if (found) return found.replace(/^http:/iu, "https:");
  return YOUTUBE_HOST.test(text) ? `https://${text}` : text;
}

/** `331`, `331s` or `1h2m3s` to seconds. */
export function startOffset(value) {
  if (!value) return 0;
  const plain = /^(\d+)s?$/u.exec(value);
  if (plain) return Number(plain[1]);
  const parts = /^(?:(\d+)h)?(?:(\d+)m)?(?:(\d+)s)?$/u.exec(value);
  if (!parts) return 0;
  return Number(parts[1] ?? 0) * 3600 + Number(parts[2] ?? 0) * 60 + Number(parts[3] ?? 0);
}

/**
 * What a YouTube link points at, or null when it is not one:
 * `{ kind: "video" | "video+list" | "playlist" | "channel", id, list, channel, t }`.
 */
export function parseYouTube(raw) {
  if (typeof raw !== "string") return null;
  const url = httpsUrl(raw.trim());
  if (!url) return null;
  const host = url.hostname.replace(/^(www|m|music)\./u, "");
  const list = LIST.test(url.searchParams.get("list") ?? "") ? url.searchParams.get("list") : null;
  const t = startOffset(url.searchParams.get("t") ?? url.searchParams.get("start") ?? "");
  let id = null;
  if (host === "youtu.be") id = url.pathname.slice(1);
  else if (host === "youtube.com" || host === "youtube-nocookie.com") {
    if (url.pathname === "/watch") id = url.searchParams.get("v");
    else if (/^\/(shorts|live|embed)\//u.test(url.pathname)) id = url.pathname.split("/")[2];
    else if (url.pathname === "/playlist" && list) return { kind: "playlist", list };
    else {
      const channel = /^\/(@[\w.-]+|channel\/UC[\w-]+)\/?/u.exec(url.pathname)?.[1];
      if (channel) return { kind: "channel", channel };
    }
  } else return null;
  if (!ID.test(id ?? "")) return null;
  return list ? { kind: "video+list", id, list, t } : { kind: "video", id, list: null, t };
}

/** Seconds as `m:ss` or `h:mm:ss`. */
export function clock(seconds) {
  let s = Number.isFinite(seconds) && seconds > 0 ? Math.floor(seconds) : 0;
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  s %= 60;
  return h
    ? `${h}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`
    : `${m}:${String(s).padStart(2, "0")}`;
}
