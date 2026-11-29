import { beforeEach, describe, expect, it, vi } from "vitest";
import { fakeFetch, fakeStorage } from "../../test-helpers.js";
import { PUBLIC } from "../sources.js";
import * as store from "../store.js";
import { DEFAULT_SERVERS, invidious } from "./index.js";

const A = "https://a.example";
const B = "https://b.example";
const video = (url) => ({
  title: "Song",
  author: "Band",
  lengthSeconds: 90,
  adaptiveFormats: [
    { itag: "251", type: "audio/webm", bitrate: 160000, url: "https://x/webm" },
    { itag: "139", type: "audio/mp4", bitrate: 48000, url: "https://x/low" },
    { itag: "140", type: "audio/mp4", bitrate: 128000, url },
  ],
});

beforeEach(() => {
  globalThis.localStorage = fakeStorage();
  store.updateNow((s) => ({ ...s, pool: { ts: Date.now(), list: [A, B] } }));
});

describe("invidious", () => {
  it("picks AAC in MP4 (itag 140) for iOS and reads the expiry", async () => {
    globalThis.fetch = fakeFetch({
      [`${A}/api/v1/videos/a2yHORIkYIk?local=true`]: { body: video(`${A}/s?expire=4102444800`) },
    });
    const r = await invidious.resolve(PUBLIC, "a2yHORIkYIk");
    expect(r).toMatchObject({
      title: "Song",
      author: "Band",
      duration: 90,
      server: A,
      audioUrl: `${A}/s?expire=4102444800`,
      expires: 4102444800000,
    });
  });

  it("fails over to the next server and remembers the one that failed", async () => {
    globalThis.fetch = fakeFetch((url) =>
      url.startsWith(A) ? { status: 503 } : { body: video(`${B}/s`) },
    );
    const r = await invidious.resolve(PUBLIC, "a2yHORIkYIk");
    expect(r.server).toBe(B);
    expect(store.load().bad[A]).toBeGreaterThan(0);
    expect(store.load().good).toBe(B);
    // next time the healthy one goes first
    globalThis.fetch = fakeFetch(() => ({ body: video(`${B}/s`) }));
    await invidious.resolve(PUBLIC, "a2yHORIkYIk");
    expect(globalThis.fetch.calls[0].url.startsWith(B)).toBe(true);
  });

  it("says nothing could play when every server fails", async () => {
    globalThis.fetch = fakeFetch(() => ({ status: 502 }));
    await expect(invidious.resolve(PUBLIC, "a2yHORIkYIk")).rejects.toMatchObject({
      code: "all-down",
    });
    expect(DEFAULT_SERVERS.length).toBeGreaterThan(0);
  });

  it("skips servers the caller excludes", async () => {
    globalThis.fetch = fakeFetch(() => ({ body: video("https://x/s") }));
    await invidious.resolve(PUBLIC, "a2yHORIkYIk", { exclude: [A] });
    expect(globalThis.fetch.calls[0].url.startsWith(B)).toBe(true);
  });

  it("reports a video with no AAC stream", async () => {
    globalThis.fetch = fakeFetch(() => ({
      body: { title: "x", adaptiveFormats: [{ type: "audio/webm", url: "u" }] },
    }));
    await expect(invidious.resolve(PUBLIC, "a2yHORIkYIk")).rejects.toMatchObject({
      code: "no-audio",
    });
  });

  it("with one named server there is no failover and its own error shows", async () => {
    const own = { id: A, type: "invidious", origin: A, label: "a.example" };
    globalThis.fetch = fakeFetch(() => new TypeError("Failed to fetch"));
    await expect(invidious.resolve(own, "a2yHORIkYIk")).rejects.toMatchObject({
      code: "unreachable",
    });
  });

  it("lists a playlist and a channel", async () => {
    globalThis.fetch = fakeFetch((url) => {
      if (url.includes("/playlists/PLx"))
        return { body: { title: "Mix", videos: [{ videoId: "a2yHORIkYIk", title: "One" }, {}] } };
      if (url.includes("/resolveurl")) return { body: { ucid: "UCabc" } };
      if (url.includes("/channels/UCabc/videos"))
        return { body: { videos: [{ videoId: "bbbbbbbbbbb", title: "Two" }] } };
      return { status: 404 };
    });
    expect(await invidious.list(PUBLIC, { list: "PLx" })).toEqual({
      title: "Mix",
      items: [{ id: "a2yHORIkYIk", title: "One", author: "", duration: 0 }],
    });
    expect((await invidious.list(PUBLIC, { kind: "channel", channel: "@somebody" })).items).toEqual(
      [{ id: "bbbbbbbbbbb", title: "Two", author: "", duration: 0 }],
    );
  });

  it("reads a video's channel and lists a channel named by id without a lookup", async () => {
    globalThis.fetch = fakeFetch((url) => {
      if (url.includes("/videos/a2yHORIkYIk"))
        return { body: { ...video(`${A}/s`), authorId: "UCabc123" } };
      if (url.includes("/channels/UCabc123/videos"))
        return {
          body: {
            videos: [{ videoId: "bbbbbbbbbbb", title: "Two", author: "Band", lengthSeconds: 61 }],
          },
        };
      return { status: 404 };
    });
    expect((await invidious.resolve(PUBLIC, "a2yHORIkYIk")).channelId).toBe("UCabc123");
    const listed = await invidious.list(PUBLIC, { kind: "channel", channel: "channel/UCabc123" });
    expect(listed.items).toEqual([
      { id: "bbbbbbbbbbb", title: "Two", author: "Band", duration: 61 },
    ]);
    expect(globalThis.fetch.calls.some((c) => c.url.includes("/resolveurl"))).toBe(false);
  });

  it("a Cancel is not the server's fault: it is rethrown and nothing is marked bad", async () => {
    globalThis.fetch = fakeFetch(
      () => new DOMException("The operation was aborted.", "AbortError"),
    );
    await expect(invidious.resolve(PUBLIC, "a2yHORIkYIk")).rejects.toMatchObject({
      name: "AbortError",
    });
    expect(globalThis.fetch.calls).toHaveLength(1); // the other servers are not tried
    expect(store.load().bad).toEqual({});
  });

  it("a video that is gone is the video's problem: one request, no server marked bad", async () => {
    globalThis.fetch = fakeFetch(() => ({ status: 404, body: { error: "Video unavailable" } }));
    await expect(invidious.resolve(PUBLIC, "a2yHORIkYIk")).rejects.toMatchObject({
      code: "not-found",
    });
    expect(globalThis.fetch.calls).toHaveLength(1);
    expect(store.load().bad).toEqual({});

    globalThis.fetch = fakeFetch(() => ({ status: 200, body: { error: "This video is private" } }));
    await expect(invidious.resolve(PUBLIC, "a2yHORIkYIk")).rejects.toMatchObject({
      code: "not-found",
    });
    expect(store.load().bad).toEqual({});
  });

  it("a bot check is the server's problem: it is marked bad and the next one is tried", async () => {
    globalThis.fetch = fakeFetch((url) =>
      url.startsWith(A)
        ? { status: 200, body: { error: "Sign in to confirm you're not a bot" } }
        : { body: video(`${B}/s`) },
    );
    const r = await invidious.resolve(PUBLIC, "a2yHORIkYIk");
    expect(r.server).toBe(B);
    expect(store.load().bad[A]).toBeGreaterThan(0);
  });

  it("gives up after four servers instead of working through a long list", async () => {
    store.updateNow((s) => ({
      ...s,
      pool: {
        ts: Date.now(),
        list: [
          "https://1.example",
          "https://2.example",
          "https://3.example",
          "https://4.example",
          "https://5.example",
          "https://6.example",
        ],
      },
    }));
    globalThis.fetch = fakeFetch(() => ({ status: 503 }));
    await expect(invidious.resolve(PUBLIC, "a2yHORIkYIk")).rejects.toMatchObject({
      code: "all-down",
    });
    expect(globalThis.fetch.calls).toHaveLength(4);
  });

  it("health is a real lookup, not just a stats page that answers", async () => {
    const own = { id: A, type: "invidious", origin: A, label: "a.example" };
    globalThis.fetch = fakeFetch((url) =>
      url.includes("/stats")
        ? { body: { software: { name: "invidious" } } }
        : { status: 403, body: "forbidden" },
    );
    expect(await invidious.health(own)).toMatchObject({ ok: false });
    globalThis.fetch = fakeFetch((url) =>
      url.includes("/stats")
        ? { body: { software: { name: "invidious" } } }
        : { body: video(`${A}/s`) },
    );
    expect(await invidious.health(own)).toMatchObject({ ok: true });
  });

  it("discovers servers from the directory and keeps them for hours", async () => {
    store.updateNow((s) => ({ ...s, pool: null }));
    const directory = [
      ["good.example", { api: true, cors: true, type: "https" }],
      ["nocors.example", { api: true, cors: false, type: "https" }],
      ["onion.example", { api: true, cors: true, type: "onion" }],
    ];
    globalThis.fetch = fakeFetch({
      "https://api.invidious.io/instances.json": { body: directory },
    });
    const { discover } = await import("./index.js");
    expect(await discover()).toEqual(["https://good.example"]);
    globalThis.fetch = vi.fn();
    expect(await discover()).toEqual(["https://good.example"]);
    expect(globalThis.fetch).not.toHaveBeenCalled();
  });

  it("recognises an Invidious server and rejects other JSON", async () => {
    globalThis.fetch = fakeFetch({
      [`${A}/api/v1/stats`]: { body: { software: { name: "invidious" } } },
    });
    expect(await invidious.probe(A)).toBe(true);
    globalThis.fetch = fakeFetch({ [`${A}/api/v1/stats`]: { body: { hello: 1 } } });
    await expect(invidious.probe(A)).rejects.toMatchObject({ code: "unsupported" });
  });
});
