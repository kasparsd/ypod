// A fake world for development and the end-to-end tests, as a Vite plugin. It starts, beside the
// page's own server, a few small servers on the next ports:
//
//   +1  a ypod relay (the real one from tools/relay, with a fake yt-dlp), token `secret-token-1234`
//   +2  a healthy Invidious server
//   +3  an Invidious server that answers 503 to everything
//   +4  an ordinary web page: neither a relay nor Invidious
//
// All of them answer CORS for any page. Videos `aaaaaaaaaaa`, `bbbbbbbbbbb` and `ccccccccccc` are
// eight-second tones; `noaudio0000` has no audio stream. Playlist `PLmock1` and channel `@mock` hold
// the three. `/_mock/hits` lists the requests a server got, `/_mock/fail-media?n=1` makes its next
// media requests fail, and `/_mock/reset` clears both.

import { createServer } from "node:http";
import { createRelay } from "./relay/server.js";

export const PORT = Number(process.env.PORT ?? 8443);
export const DELAY = Number(process.env.DELAY_MS ?? 0);
export const TOKEN = "secret-token-1234";

const VIDEOS = {
  aaaaaaaaaaa: { title: "First song", author: "Alice Audio", pitch: 440 },
  bbbbbbbbbbb: { title: "Second song", author: "Alice Audio", pitch: 550 },
  ccccccccccc: { title: "Third song", author: "Alice Audio", pitch: 660 },
  dQw4w9WgXcQ: { title: "Health check video", author: "Alice Audio", pitch: 330, hidden: true }, // what a health check looks up
  noaudio0000: { title: "A video without audio", author: "Silent Sam", pitch: 0 },
};
const SECONDS = 8;
const CHANNEL = "UCmock0000000000000000";
const RATE = 8000;

function tone(pitch) {
  const data = Buffer.alloc(SECONDS * RATE);
  for (let i = 0; i < data.length; i++)
    data[i] = 128 + Math.round(40 * Math.sin((2 * Math.PI * pitch * i) / RATE));
  const head = Buffer.alloc(44);
  head.write("RIFF", 0);
  head.writeUInt32LE(36 + data.length, 4);
  head.write("WAVEfmt ", 8);
  head.writeUInt32LE(16, 16);
  head.writeUInt16LE(1, 20);
  head.writeUInt16LE(1, 22);
  head.writeUInt32LE(RATE, 24);
  head.writeUInt32LE(RATE, 28);
  head.writeUInt16LE(1, 32);
  head.writeUInt16LE(8, 34);
  head.write("data", 36);
  head.writeUInt32LE(data.length, 40);
  return Buffer.concat([head, data]);
}
const WAVS = Object.fromEntries(
  Object.entries(VIDEOS)
    .filter(([, v]) => v.pitch && !v.hidden)
    .map(([id, v]) => [id, tone(v.pitch)]),
);

const cors = (res) => {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Headers", "*");
  res.setHeader("Access-Control-Expose-Headers", "Content-Range, Content-Length, Accept-Ranges");
};
const send = (res, status, body, type = "application/json") => {
  res.writeHead(status, { "Content-Type": type });
  res.end(typeof body === "string" ? body : JSON.stringify(body));
};
const later = (ms) => (ms ? new Promise((r) => setTimeout(r, ms)) : null);

/** Serves a WAV with Range support. */
function media(req, res, id, state) {
  const wav = WAVS[id];
  if (!wav) return send(res, 404, { error: "no such media" });
  if (state.failMedia > 0) {
    state.failMedia -= 1;
    return send(res, 500, { error: "media failure on request" });
  }
  const m = /^bytes=(\d+)-(\d*)$/u.exec(req.headers.range ?? "");
  const start = m ? Number(m[1]) : 0;
  const end = m?.[2] ? Math.min(Number(m[2]), wav.length - 1) : wav.length - 1;
  res.writeHead(m ? 206 : 200, {
    "Content-Type": "audio/wav",
    "Accept-Ranges": "bytes",
    "Content-Length": end - start + 1,
    ...(m ? { "Content-Range": `bytes ${start}-${end}/${wav.length}` } : {}),
  });
  res.end(wav.subarray(start, end + 1));
}

function invidious(port, { down = false } = {}) {
  const state = { hits: [], failMedia: 0 };
  const base = `http://localhost:${port}`;
  const server = createServer(async (req, res) => {
    cors(res);
    if (req.method === "OPTIONS") return res.writeHead(204).end();
    const url = new URL(req.url, base);
    if (url.pathname === "/_mock/hits") return send(res, 200, state.hits);
    if (url.pathname === "/_mock/reset") {
      state.hits = [];
      state.failMedia = 0;
      return send(res, 200, { ok: true });
    }
    if (url.pathname === "/_mock/fail-media") {
      state.failMedia = Number(url.searchParams.get("n") ?? 1);
      return send(res, 200, { ok: true });
    }
    state.hits.push(url.pathname);
    await later(DELAY);
    if (down) return send(res, 503, { error: "down" });
    const path = url.pathname;
    if (path === "/api/v1/stats")
      return send(res, 200, { version: "mock", software: { name: "invidious", version: "mock" } });
    const mediaId = /^\/media\/([\w-]{11})\.wav$/u.exec(path)?.[1];
    if (mediaId) return media(req, res, mediaId, state);
    const videoId = /^\/api\/v1\/videos\/([\w-]{11})$/u.exec(path)?.[1];
    if (videoId) {
      const v = VIDEOS[videoId];
      if (!v) return send(res, 404, { error: "Video unavailable" });
      return send(res, 200, {
        title: v.title,
        author: v.author,
        authorId: CHANNEL,
        lengthSeconds: SECONDS,
        adaptiveFormats: v.pitch
          ? [
              {
                itag: "140",
                type: 'audio/mp4; codecs="mp4a.40.2"',
                bitrate: 128000,
                url: `${base}/media/${videoId}.wav`,
              },
            ]
          : [{ itag: "248", type: "video/webm", bitrate: 1, url: `${base}/media/x` }],
      });
    }
    const videos = Object.entries(VIDEOS)
      .filter(([, v]) => v.pitch && !v.hidden)
      .map(([key, v]) => ({
        videoId: key,
        title: v.title,
        author: v.author,
        lengthSeconds: SECONDS,
      }));
    if (path === "/api/v1/playlists/PLmock1")
      return send(res, 200, { title: "Mock playlist", videos });
    if (path.startsWith("/api/v1/playlists/"))
      return send(res, 404, { error: "Playlist does not exist" });
    if (path === "/api/v1/resolveurl") {
      return url.searchParams.get("url")?.includes("@mock")
        ? send(res, 200, { ucid: "UCmock0000000000000000" })
        : send(res, 404, { error: "Could not extract channel" });
    }
    if (path === "/api/v1/channels/UCmock0000000000000000/videos")
      return send(res, 200, { videos });
    return send(res, 404, { error: "not found" });
  });
  return server;
}

function relayServer(mediaPort) {
  const fakeYtdlp = async (args) => {
    const url = args.at(-1);
    if (args.includes("--flat-playlist")) {
      if (url.includes("PLmock1") || url.includes("@mock") || url.includes(CHANNEL)) {
        return {
          title: url.includes("@mock") || url.includes(CHANNEL) ? "Mock channel" : "Mock playlist",
          entries: Object.entries(VIDEOS)
            .filter(([, v]) => v.pitch && !v.hidden)
            .map(([key, v]) => ({
              id: key,
              title: v.title,
              uploader: v.author,
              duration: SECONDS,
            })),
        };
      }
      throw new Error("ERROR: playlist does not exist");
    }
    const id = /v=([\w-]{11})/u.exec(url)?.[1];
    const known = VIDEOS[id];
    if (!known?.pitch) throw new Error("ERROR: Video unavailable");
    return {
      title: known.title,
      uploader: known.author,
      channel_id: CHANNEL,
      duration: SECONDS,
      url: `http://localhost:${mediaPort}/media/${id}.wav`,
      ext: "wav",
    };
  };
  const relay = createRelay({ token: TOKEN, origins: ["*"], ytdlp: fakeYtdlp });
  const slow = (req, res) => {
    const run = () => relay.handler(req, res);
    DELAY ? setTimeout(run, DELAY) : run();
  };
  return createServer(slow);
}

function plainPage() {
  return createServer((req, res) => {
    cors(res);
    if (req.method === "OPTIONS") return res.writeHead(204).end();
    send(res, 200, "<!doctype html><title>Just a web page</title>", "text/html");
  });
}

/** Starts the fake servers beside the page's own port and returns a function that stops them. */
export function startMock(port = PORT) {
  const servers = [
    [port + 1, relayServer(port + 2)],
    [port + 2, invidious(port + 2)],
    [port + 3, invidious(port + 3, { down: true })],
    [port + 4, plainPage()],
  ];
  for (const [at, fake] of servers) {
    fake.on("error", (error) => console.warn(`mock: port ${at}: ${error.message}`));
    fake.listen(at, "localhost");
  }
  return () => {
    for (const [, fake] of servers) fake.close();
  };
}

export function mockServer() {
  let stop;
  const start = (httpServer, config) => {
    const port = config.server?.port ?? PORT;
    stop = startMock(port);
    httpServer?.once("close", () => stop?.());
    console.log(
      `mock: relay :${port + 1} (token ${TOKEN}), Invidious :${port + 2}, down :${port + 3}, plain page :${port + 4}`,
    );
  };
  return {
    name: "ypod-mock",
    configureServer(dev) {
      dev.httpServer?.once("listening", () => start(dev.httpServer, dev.config));
    },
    configurePreviewServer(preview) {
      preview.httpServer?.once("listening", () => start(preview.httpServer, preview.config));
    },
  };
}
