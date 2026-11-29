#!/usr/bin/env node

// The ypod relay: a small server you run on a clean (home) connection so the ypod page can play
// YouTube audio. It asks yt-dlp for the audio address, hands the page its own signed address on this
// server, and proxies the bytes with Range support. The protocol is in docs/relay.md.
//
//   YPOD_TOKEN=<long random secret> node tools/relay/server.js
//
// No dependencies beyond Node 22 and a yt-dlp binary on the PATH.

import { spawn } from "node:child_process";
import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { once } from "node:events";
import { createServer } from "node:http";
import { fileURLToPath } from "node:url";

export const API = 1;
const ID = /^[\w-]{11}$/u;
const LIST = /^[\w-]{2,80}$/u;
const CHANNEL = /^(@[\w.-]{1,60}|channel\/UC[\w-]{20,30})$/u;
const CHUNK = 4 * 1024 * 1024; // googlevideo throttles open-ended ranges, so ask for bounded ones
const INFO_TTL = 20 * 60e3;
const LIST_TTL = 5 * 60e3;
const SIGNED_FOR = 6 * 3600e3;
const LIST_MAX = 200;

/** Runs yt-dlp with these arguments and returns its JSON answer. */
export function runYtdlp(args, { bin = process.env.YTDLP ?? "yt-dlp", timeout = 90_000 } = {}) {
  return new Promise((resolve, reject) => {
    const child = spawn(bin, args, { stdio: ["ignore", "pipe", "pipe"], timeout });
    let out = "";
    let err = "";
    child.stdout.on("data", (chunk) => {
      out += chunk;
    });
    child.stderr.on("data", (chunk) => {
      err += chunk;
    });
    child.on("error", (error) => reject(new Error(`could not run ${bin}: ${error.message}`)));
    child.on("close", (code) => {
      if (code !== 0) {
        const line = err.split("\n").find((l) => /ERROR/u.test(l)) ?? err.trim().split("\n").pop();
        return reject(new Error(line || `${bin} exited with ${code}`));
      }
      try {
        resolve(JSON.parse(out));
      } catch {
        reject(new Error(`${bin} did not return JSON`));
      }
    });
  });
}

const MIME = {
  m4a: "audio/mp4",
  mp4: "audio/mp4",
  webm: "audio/webm",
  opus: "audio/ogg",
  wav: "audio/wav",
};

/** What the relay keeps of yt-dlp's answer for one video. */
export function audioInfo(raw) {
  const format = raw.requested_formats?.[0] ?? raw;
  if (!format?.url) throw new Error("yt-dlp found no audio stream");
  return {
    title: String(raw.title ?? ""),
    author: String(raw.uploader ?? raw.channel ?? ""),
    channelId: /^UC[\w-]{20,30}$/u.test(raw.channel_id ?? "") ? raw.channel_id : "",
    duration: Number(raw.duration) || 0,
    streamUrl: format.url,
    headers: format.http_headers ?? raw.http_headers ?? {},
    contentType: MIME[format.ext] ?? "audio/mp4",
  };
}

const AUDIO_FORMAT = "bestaudio[ext=m4a]/bestaudio";

const sameOrigin = (req) => {
  const proto =
    req.headers["x-forwarded-proto"]?.split(",")[0].trim() ??
    (req.socket.encrypted ? "https" : "http");
  return `${proto}://${req.headers.host}`;
};

/**
 * Makes the relay's request handler. Everything outside the process is injectable, so the tests
 * run it with a fake yt-dlp and a fake upstream.
 */
export function createRelay({
  token,
  secret = randomBytes(32),
  origins = [],
  publicUrl,
  ytdlp = runYtdlp,
  fetchUpstream = fetch,
  now = Date.now,
}) {
  if (!token || token.length < 16) throw new Error("YPOD_TOKEN must be at least 16 characters");
  const tokenBuffer = Buffer.from(token);
  const infos = new Map();
  const lists = new Map();

  const sign = (id, exp) => createHmac("sha256", secret).update(`${id}.${exp}`).digest("hex");
  const safeEqual = (a, b) => {
    const x = Buffer.from(a);
    const y = Buffer.from(b);
    return x.length === y.length && timingSafeEqual(x, y);
  };
  const authorized = (req) => {
    const given = /^Bearer (.+)$/u.exec(req.headers.authorization ?? "")?.[1] ?? "";
    return given.length > 0 && safeEqual(Buffer.from(given), tokenBuffer);
  };
  const originAllowed = (origin) => !origin || origins.includes("*") || origins.includes(origin);

  function cors(req, res, open = false) {
    const origin = req.headers.origin;
    if (open) res.setHeader("Access-Control-Allow-Origin", "*");
    else if (origin && originAllowed(origin)) {
      res.setHeader("Access-Control-Allow-Origin", origin);
      res.setHeader("Vary", "Origin");
    }
    res.setHeader("Access-Control-Allow-Headers", "Authorization, Range, Content-Type");
    res.setHeader("Access-Control-Allow-Methods", "GET, OPTIONS");
    res.setHeader("Access-Control-Expose-Headers", "Content-Range, Accept-Ranges, Content-Length");
    res.setHeader("Access-Control-Max-Age", "600");
  }

  const json = (res, status, body) => {
    res.writeHead(status, { "Content-Type": "application/json", "Cache-Control": "no-store" });
    res.end(JSON.stringify(body));
  };

  async function info(id, fresh = false) {
    const hit = infos.get(id);
    if (!fresh && hit && now() - hit.at < INFO_TTL) return hit.value;
    const raw = await ytdlp([
      "--no-playlist",
      "--dump-single-json",
      "-f",
      AUDIO_FORMAT,
      "--",
      `https://www.youtube.com/watch?v=${id}`,
    ]);
    const value = audioInfo(raw);
    infos.set(id, { at: now(), value });
    if (infos.size > 200) infos.delete(infos.keys().next().value);
    return value;
  }

  async function list(kind, key) {
    const cacheKey = `${kind}:${key}`;
    const hit = lists.get(cacheKey);
    if (hit && now() - hit.at < LIST_TTL) return hit.value;
    const url =
      kind === "list"
        ? `https://www.youtube.com/playlist?list=${key}`
        : `https://www.youtube.com/${key}/videos`;
    const raw = await ytdlp([
      "--flat-playlist",
      "--dump-single-json",
      "--playlist-end",
      String(LIST_MAX),
      "--",
      url,
    ]);
    const value = {
      title: String(raw.title ?? ""),
      items: (raw.entries ?? [])
        .filter((e) => e?.id && ID.test(e.id))
        .map((e) => ({
          id: e.id,
          title: String(e.title ?? ""),
          author: String(e.uploader ?? e.channel ?? ""),
          duration: Number(e.duration) || 0,
        })),
    };
    lists.set(cacheKey, { at: now(), value });
    return value;
  }

  async function pipeBody(response, res, signal) {
    for await (const chunk of response.body) {
      if (signal.aborted) return;
      if (!res.write(chunk)) await once(res, "drain");
    }
  }

  async function audio(req, res, url) {
    const id = url.searchParams.get("id") ?? "";
    const exp = Number(url.searchParams.get("exp"));
    const sig = url.searchParams.get("sig") ?? "";
    if (!ID.test(id) || !Number.isFinite(exp) || exp < now() || !safeEqual(sig, sign(id, exp))) {
      return json(res, 403, { error: "This audio address is not valid or has expired" });
    }
    const asked = req.headers.range;
    const match = asked ? /^bytes=(\d+)-(\d*)$/u.exec(asked) : null;
    if (asked && !match) {
      res.writeHead(416, { "Content-Range": "bytes */*" });
      return res.end();
    }
    const start = match ? Number(match[1]) : 0;
    const wantedEnd = match?.[2] ? Number(match[2]) : undefined;

    const aborted = new AbortController();
    res.on("close", () => aborted.abort());
    const fetchRange = (source, from, to) =>
      fetchUpstream(source.streamUrl, {
        headers: { ...source.headers, Range: `bytes=${from}-${to}` },
        signal: aborted.signal,
      });
    const firstTo = Math.min(wantedEnd ?? Number.POSITIVE_INFINITY, start + CHUNK - 1);

    let meta = await info(id);
    let first = await fetchRange(meta, start, firstTo);
    if (!first.ok) {
      meta = await info(id, true); // the stream address may have gone stale: ask yt-dlp again once
      first = await fetchRange(meta, start, firstTo);
    }
    if (first.status === 416) {
      res.writeHead(416, { "Content-Range": "bytes */*" });
      return res.end();
    }
    if (first.status !== 206) return json(res, 502, { error: `upstream answered ${first.status}` });
    const total = Number(/\/(\d+)$/u.exec(first.headers.get("content-range") ?? "")?.[1]);
    if (!Number.isFinite(total)) return json(res, 502, { error: "upstream gave no size" });
    const end = Math.min(wantedEnd ?? total - 1, total - 1);

    res.writeHead(match ? 206 : 200, {
      "Content-Type": meta.contentType,
      "Accept-Ranges": "bytes",
      "Content-Length": String(end - start + 1),
      "Cache-Control": "private, no-store",
      ...(match ? { "Content-Range": `bytes ${start}-${end}/${total}` } : {}),
    });
    await pipeBody(first, res, aborted.signal);
    for (let pos = start + CHUNK; pos <= end && !aborted.signal.aborted; pos += CHUNK) {
      const next = await fetchRange(meta, pos, Math.min(end, pos + CHUNK - 1));
      if (next.status !== 206) break;
      await pipeBody(next, res, aborted.signal);
    }
    res.end();
  }

  async function handle(req, res) {
    const url = new URL(req.url, "http://relay.local");
    if (req.method === "OPTIONS") {
      cors(req, res, url.pathname === "/ypod.json");
      res.writeHead(204);
      return res.end();
    }
    if (req.method !== "GET") return json(res, 405, { error: "GET only" });
    if (url.pathname === "/ypod.json") {
      cors(req, res, true);
      return json(res, 200, { name: "ypod-relay", api: API, auth: "bearer" });
    }
    if (!originAllowed(req.headers.origin))
      return json(res, 403, { error: "This page may not use this relay" });
    cors(req, res);
    if (url.pathname === "/v1/audio") return audio(req, res, url);
    if (!authorized(req)) return json(res, 401, { error: "Missing or wrong token" });
    if (url.pathname === "/v1/check") return json(res, 200, { ok: true });
    if (url.pathname === "/v1/resolve") {
      const id = url.searchParams.get("id") ?? "";
      if (!ID.test(id)) return json(res, 400, { error: "Not a video id" });
      const meta = await info(id);
      const exp = now() + SIGNED_FOR;
      const base = publicUrl ?? sameOrigin(req);
      return json(res, 200, {
        id,
        title: meta.title,
        author: meta.author,
        duration: meta.duration,
        channelId: meta.channelId,
        audioUrl: `${base}/v1/audio?id=${id}&exp=${exp}&sig=${sign(id, exp)}`,
        expires: exp,
      });
    }
    if (url.pathname === "/v1/list") {
      const playlist = url.searchParams.get("list");
      const channel = url.searchParams.get("channel");
      if (playlist && LIST.test(playlist)) return json(res, 200, await list("list", playlist));
      if (channel && CHANNEL.test(channel)) return json(res, 200, await list("channel", channel));
      return json(res, 400, { error: "Give a playlist id or a channel" });
    }
    return json(res, 404, { error: "Not found" });
  }

  const handler = (req, res) => {
    handle(req, res).catch((error) => {
      if (res.headersSent) return res.destroy();
      json(res, 502, { error: String(error?.message ?? error).slice(0, 300) });
    });
  };
  return { handler, server: () => createServer(handler) };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const {
    YPOD_TOKEN,
    YPOD_ORIGINS,
    YPOD_PUBLIC_URL,
    YPOD_SECRET,
    PORT = "8787",
    HOST = "127.0.0.1",
  } = process.env;
  if (!YPOD_TOKEN) {
    console.error("Set YPOD_TOKEN to a long random secret, for example: openssl rand -hex 24");
    process.exit(1);
  }
  const relay = createRelay({
    token: YPOD_TOKEN,
    secret: YPOD_SECRET ? Buffer.from(YPOD_SECRET) : undefined,
    origins: (YPOD_ORIGINS ?? "https://kasparsd.github.io")
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean),
    publicUrl: YPOD_PUBLIC_URL?.replace(/\/$/u, ""),
  });
  relay.server().listen(Number(PORT), HOST, () => {
    console.log(`ypod relay on http://${HOST}:${PORT} (api ${API}). Put HTTPS in front of it.`);
  });
}
