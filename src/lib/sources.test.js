import { describe, expect, it } from "vitest";
import { fakeFetch } from "../test-helpers.js";
import { allSources, backendFor, detect, findSource, makeSource, PUBLIC } from "./sources.js";

describe("detect", () => {
  it("finds a relay first", async () => {
    globalThis.fetch = fakeFetch({
      "https://r.example/ypod.json": { body: { name: "ypod-relay", api: 1 } },
    });
    expect(await detect("r.example")).toEqual({ type: "relay", origin: "https://r.example" });
  });

  it("finds an Invidious server when there is no relay", async () => {
    globalThis.fetch = fakeFetch({
      "https://i.example/ypod.json": { status: 404 },
      "https://i.example/api/v1/stats": { body: { software: { name: "invidious" } } },
    });
    expect(await detect("https://i.example/")).toEqual({
      type: "invidious",
      origin: "https://i.example",
    });
  });

  it("says not supported for a server that answers but is neither", async () => {
    globalThis.fetch = fakeFetch(() => ({ status: 404 }));
    await expect(detect("web.example")).rejects.toMatchObject({ code: "unsupported" });
  });

  it("says can't reach for a server that does not answer", async () => {
    globalThis.fetch = fakeFetch(() => new TypeError("Failed to fetch"));
    await expect(detect("down.example")).rejects.toMatchObject({ code: "unreachable" });
  });

  it("rejects what is not a server address", async () => {
    await expect(detect("https://r.example/some/path")).rejects.toMatchObject({
      code: "bad-server",
    });
    await expect(detect("")).rejects.toMatchObject({ code: "bad-server" });
  });
});

describe("sources", () => {
  it("always includes the public source, last", () => {
    const relay = makeSource({ type: "relay", origin: "https://r.example" }, "tok");
    expect(allSources([relay]).map((s) => s.id)).toEqual(["https://r.example", "public"]);
    expect(findSource([relay], "public")).toBe(PUBLIC);
    expect(findSource([relay], "gone")).toBeUndefined();
    expect(backendFor(relay)).toBeDefined();
    expect(backendFor({ type: "mystery" })).toBeUndefined();
  });
  it("keeps a token only on relays", () => {
    expect(makeSource({ type: "invidious", origin: "https://i.example" }, "x")).not.toHaveProperty(
      "token",
    );
    expect(makeSource({ type: "relay", origin: "https://r.example" }, "x").token).toBe("x");
  });
});
