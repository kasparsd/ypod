import { createServer } from "node:http";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { audioInfo, createRelay } from "./server.js";

const BYTES = Buffer.from(Array.from({ length: 10_000 }, (_, i) => i % 251));
const ID = "dQw4w9WgXcQ";
const TOKEN = "t".repeat(24);

let upstream;
let relayServer;
let base;
const calls = [];

beforeAll(async () => {
  upstream = createServer((req, res) => {
    const m = /^bytes=(\d+)-(\d+)$/u.exec(req.headers.range ?? "");
    if (!m) {
      res.writeHead(200).end(BYTES);
      return;
    }
    const [s, e] = [Number(m[1]), Math.min(Number(m[2]), BYTES.length - 1)];
    res.writeHead(206, { "Content-Range": `bytes ${s}-${e}/${BYTES.length}` });
    res.end(BYTES.subarray(s, e + 1));
  });
  await new Promise((r) => upstream.listen(0, "127.0.0.1", r));
  const upstreamUrl = `http://127.0.0.1:${upstream.address().port}/a.m4a`;
  const relay = createRelay({
    token: TOKEN,
    origins: ["https://page.example"],
    ytdlp: async (args) => {
      calls.push(args);
      return args.includes("--flat-playlist")
        ? {
            title: "Mix",
            entries: [
              { id: ID, title: "One", uploader: "Band", duration: 61 },
              { id: "bad", title: "x" },
            ],
          }
        : {
            title: "Song",
            uploader: "Band",
            duration: 12,
            channel_id: "UCabcdefghijklmnopqrstuv",
            url: upstreamUrl,
            ext: "m4a",
          };
    },
  });
  relayServer = relay.server();
  await new Promise((r) => relayServer.listen(0, "127.0.0.1", r));
  base = `http://127.0.0.1:${relayServer.address().port}`;
});
afterAll(() => {
  upstream.close();
  relayServer.close();
});

const auth = { Authorization: `Bearer ${TOKEN}`, Origin: "https://page.example" };

describe("relay", () => {
  it("identifies itself to any page without a token", async () => {
    const r = await fetch(`${base}/ypod.json`, { headers: { Origin: "https://anything.example" } });
    expect(await r.json()).toMatchObject({ name: "ypod-relay", api: 1 });
    expect(r.headers.get("access-control-allow-origin")).toBe("*");
  });

  it("refuses a missing or wrong token, and pages that are not allowed", async () => {
    expect(
      (await fetch(`${base}/v1/check`, { headers: { Origin: "https://page.example" } })).status,
    ).toBe(401);
    expect(
      (
        await fetch(`${base}/v1/check`, {
          headers: { Authorization: "Bearer nope", Origin: "https://page.example" },
        })
      ).status,
    ).toBe(401);
    expect(
      (await fetch(`${base}/v1/check`, { headers: { ...auth, Origin: "https://evil.example" } }))
        .status,
    ).toBe(403);
  });

  it("answers the CORS preflight with the headers the page sends", async () => {
    const r = await fetch(`${base}/v1/resolve`, {
      method: "OPTIONS",
      headers: { Origin: "https://page.example" },
    });
    expect(r.status).toBe(204);
    expect(r.headers.get("access-control-allow-origin")).toBe("https://page.example");
    expect(r.headers.get("access-control-allow-headers")).toContain("Authorization");
  });

  it("resolves a video to metadata and a signed address on its own origin", async () => {
    const r = await fetch(`${base}/v1/resolve?id=${ID}`, { headers: auth });
    const body = await r.json();
    expect(body).toMatchObject({
      id: ID,
      title: "Song",
      author: "Band",
      duration: 12,
      channelId: "UCabcdefghijklmnopqrstuv",
    });
    expect(new URL(body.audioUrl).origin).toBe(base);
    expect(body.expires).toBeGreaterThan(Date.now());
  });

  it("rejects ids that are not video ids before they reach yt-dlp", async () => {
    expect((await fetch(`${base}/v1/resolve?id=--exec%20x`, { headers: auth })).status).toBe(400);
    expect((await fetch(`${base}/v1/list?channel=%40a%20b`, { headers: auth })).status).toBe(400);
    for (const args of calls) expect(args).toContain("--");
  });

  it("lists a playlist, dropping malformed ids", async () => {
    const r = await fetch(`${base}/v1/list?list=PLabc123`, { headers: auth });
    expect(await r.json()).toEqual({
      title: "Mix",
      items: [{ id: ID, title: "One", author: "Band", duration: 61 }],
    });
  });

  it("streams audio with ranges, signed", async () => {
    const { audioUrl } = await (
      await fetch(`${base}/v1/resolve?id=${ID}`, { headers: auth })
    ).json();
    const part = await fetch(audioUrl, { headers: { Range: "bytes=100-199" } });
    expect(part.status).toBe(206);
    expect(part.headers.get("content-range")).toBe(`bytes 100-199/${BYTES.length}`);
    expect(Buffer.from(await part.arrayBuffer())).toEqual(BYTES.subarray(100, 200));

    const open = await fetch(audioUrl, { headers: { Range: "bytes=9000-" } });
    expect(open.status).toBe(206);
    expect(Buffer.from(await open.arrayBuffer())).toEqual(BYTES.subarray(9000));

    const whole = await fetch(audioUrl);
    expect(whole.status).toBe(200);
    expect(Buffer.from(await whole.arrayBuffer())).toEqual(BYTES);
  });

  it("refuses an altered or expired audio address", async () => {
    const { audioUrl } = await (
      await fetch(`${base}/v1/resolve?id=${ID}`, { headers: auth })
    ).json();
    const altered = new URL(audioUrl);
    altered.searchParams.set("id", "AAAAAAAAAAA");
    expect((await fetch(altered)).status).toBe(403);
    const expired = new URL(audioUrl);
    expired.searchParams.set("exp", "1000");
    expect((await fetch(expired)).status).toBe(403);
  });
});

describe("audioInfo", () => {
  it("takes the stream from requested_formats when there are several", () => {
    expect(
      audioInfo({ title: "t", requested_formats: [{ url: "https://x/a", ext: "webm" }] })
        .contentType,
    ).toBe("audio/webm");
  });
  it("fails when there is no stream", () => {
    expect(() => audioInfo({ title: "t" })).toThrow(/no audio/u);
  });
});
