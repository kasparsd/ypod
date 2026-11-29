import { getJson } from "../http.js";
import { emptyList, noAudio, serverError } from "../problem.js";

// A ypod relay is a small server the person runs on a clean (home) connection. It speaks the ypod
// relay API (docs/relay.md): /ypod.json to identify itself, then, with the access token as a Bearer
// header, /v1/check, /v1/resolve and /v1/list. The audio itself comes from the relay's own origin
// under a short-lived signed address, because an <audio> element can't send a header.

export const RELAY_API = 1;

const url = (source, path, params) => {
  const target = new URL(path, source.origin);
  for (const [key, value] of Object.entries(params ?? {})) target.searchParams.set(key, value);
  return target.href;
};

export const relay = {
  async resolve(source, id) {
    const json = await getJson(url(source, "/v1/resolve", { id }), { token: source.token });
    let audio;
    try {
      audio = new URL(json.audioUrl, source.origin);
    } catch {
      throw noAudio();
    }
    // The signed address must stay on the relay: never send the person's audio request elsewhere.
    if (audio.origin !== new URL(source.origin).origin) {
      throw serverError(source.origin, 200, "The relay named an audio address on another origin");
    }
    return {
      id,
      title: String(json.title ?? ""),
      author: String(json.author ?? ""),
      duration: Number(json.duration) || 0,
      channelId: typeof json.channelId === "string" ? json.channelId : "",
      audioUrl: audio.href,
      expires: Number(json.expires) > 0 ? Number(json.expires) : Date.now() + 3600e3,
      server: source.origin,
    };
  },

  async list(source, parsed) {
    const params = parsed.list ? { list: parsed.list } : { channel: parsed.channel };
    const json = await getJson(url(source, "/v1/list", params), {
      token: source.token,
      timeout: 60000,
    });
    const items = (json.items ?? [])
      .filter((i) => i?.id)
      .map((i) => ({
        id: i.id,
        title: i.title ?? "",
        author: i.author ?? "",
        duration: Number(i.duration) || 0,
      }));
    if (!items.length) throw emptyList();
    return {
      title: json.title || (parsed.list ? "Playlist" : parsed.channel.replace(/^channel\//u, "")),
      items,
    };
  },

  async health(source) {
    await getJson(url(source, "/v1/check"), { token: source.token, timeout: 8000 });
    return { ok: true, note: "" };
  },

  /** True when the address is a ypod relay speaking an API version this page knows. */
  async probe(origin) {
    const info = await getJson(`${origin}/ypod.json`, { timeout: 8000 });
    return info?.name === "ypod-relay" && info.api === RELAY_API;
  },

  mediaFailed() {
    return [];
  },
};
