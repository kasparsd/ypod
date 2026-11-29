import { beforeEach, describe, expect, it } from "vitest";
import { fakeStorage } from "../test-helpers.js";
import * as store from "./store.js";

beforeEach(() => {
  globalThis.localStorage = fakeStorage();
});

describe("store", () => {
  it("starts with the public source chosen", () => {
    expect(store.load()).toMatchObject({ selected: "public", sources: [], rate: 1 });
  });

  it("keeps updates and drops malformed sources", async () => {
    await store.update((s) => ({
      ...s,
      rate: 2,
      sources: [
        {
          id: "https://r.example",
          type: "relay",
          origin: "https://r.example",
          label: "r.example",
          token: "t",
        },
        { id: 5 },
      ],
    }));
    const saved = store.load();
    expect(saved.rate).toBe(2);
    expect(saved.sources).toHaveLength(1);
    globalThis.localStorage.setItem(
      "ypod",
      JSON.stringify({ sources: [{ id: 1 }, "x"], selected: 7 }),
    );
    expect(store.load().sources).toEqual([]);
    expect(store.load().selected).toBe("public");
  });

  it("survives damaged storage and storage that throws", () => {
    globalThis.localStorage.setItem("ypod", "{not json");
    expect(store.load().selected).toBe("public");
    globalThis.localStorage = {
      getItem() {
        throw new Error("blocked");
      },
      setItem() {
        throw new Error("blocked");
      },
    };
    expect(store.load().selected).toBe("public");
    expect(store.available()).toBe(false);
    expect(() => store.savePosition("a", 5)).not.toThrow();
  });

  it("remembers positions and caps how many", () => {
    store.savePosition("a2yHORIkYIk", 331.9);
    expect(store.position("a2yHORIkYIk")).toBe(331);
    expect(store.position("unknown")).toBe(0);
    for (let i = 0; i < 320; i++) store.savePosition(`id${i}`, i);
    expect(
      Object.keys(JSON.parse(globalThis.localStorage.getItem("ypod-pos"))).length,
    ).toBeLessThanOrEqual(300);
  });

  it("only returns a session whose current item exists", () => {
    store.saveSession({ queue: [{ id: "a" }], idx: 3 });
    expect(store.session()).toBeNull();
    store.saveSession({ queue: [{ id: "a" }], idx: 0 });
    expect(store.session().queue[0].id).toBe("a");
  });
});
