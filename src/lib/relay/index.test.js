import { describe, expect, it } from "vitest";
import { fakeFetch } from "../../test-helpers.js";
import { relay } from "./index.js";

const source = {
  id: "https://r.example",
  type: "relay",
  origin: "https://r.example",
  label: "r.example",
  token: "tok",
};

describe("relay backend", () => {
  it("sends the token as a Bearer header, never in the address", async () => {
    globalThis.fetch = fakeFetch(() => ({
      body: {
        title: "T",
        author: "A",
        duration: 5,
        audioUrl: "https://r.example/v1/audio?id=x",
        expires: 4102444800000,
      },
    }));
    const r = await relay.resolve(source, "a2yHORIkYIk");
    expect(globalThis.fetch.calls[0].init.headers.Authorization).toBe("Bearer tok");
    expect(globalThis.fetch.calls[0].url).not.toContain("tok");
    expect(r).toMatchObject({ title: "T", author: "A", duration: 5, server: "https://r.example" });
  });

  it("refuses an audio address on another origin", async () => {
    globalThis.fetch = fakeFetch(() => ({
      body: { title: "T", audioUrl: "https://evil.example/a" },
    }));
    await expect(relay.resolve(source, "a2yHORIkYIk")).rejects.toMatchObject({
      code: "server-error",
    });
  });

  it("tells a refused token from an unreachable server", async () => {
    globalThis.fetch = fakeFetch(() => ({ status: 401 }));
    await expect(relay.health(source)).rejects.toMatchObject({ code: "unauthorized" });
    globalThis.fetch = fakeFetch(() => new TypeError("Failed to fetch"));
    await expect(relay.health(source)).rejects.toMatchObject({ code: "unreachable" });
  });

  it("lists a playlist or a channel", async () => {
    globalThis.fetch = fakeFetch(() => ({
      body: { title: "", items: [{ id: "a2yHORIkYIk", title: "One" }, { title: "no id" }] },
    }));
    expect((await relay.list(source, { list: "PLx" })).items).toEqual([
      { id: "a2yHORIkYIk", title: "One", author: "", duration: 0 },
    ]);
    expect(globalThis.fetch.calls[0].url).toContain("list=PLx");
    await relay.list(source, { kind: "channel", channel: "@somebody" });
    expect(decodeURIComponent(globalThis.fetch.calls[1].url)).toContain("channel=@somebody");
  });

  it("probes /ypod.json for its name and API version", async () => {
    globalThis.fetch = fakeFetch({
      "https://r.example/ypod.json": { body: { name: "ypod-relay", api: 1 } },
    });
    expect(await relay.probe("https://r.example")).toBe(true);
    globalThis.fetch = fakeFetch({
      "https://r.example/ypod.json": { body: { name: "ypod-relay", api: 2 } },
    });
    expect(await relay.probe("https://r.example")).toBe(false);
  });
});
