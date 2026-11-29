import { describe, expect, it } from "vitest";
import {
  clock,
  normalizeLink,
  parseYouTube,
  secureUrl,
  serverOrigin,
  sharedLink,
  startOffset,
} from "./url.js";

describe("parseYouTube", () => {
  it("reads videos in every common form", () => {
    for (const link of [
      "https://www.youtube.com/watch?v=a2yHORIkYIk",
      "https://youtu.be/a2yHORIkYIk",
      "https://m.youtube.com/watch?v=a2yHORIkYIk&feature=share",
      "https://music.youtube.com/watch?v=a2yHORIkYIk",
      "https://www.youtube.com/shorts/a2yHORIkYIk",
      "https://www.youtube.com/live/a2yHORIkYIk",
      "https://www.youtube.com/embed/a2yHORIkYIk",
    ]) {
      expect(parseYouTube(link)).toMatchObject({ kind: "video", id: "a2yHORIkYIk" });
    }
  });

  it("keeps the start offset in every spelling", () => {
    expect(parseYouTube("https://www.youtube.com/watch?v=a2yHORIkYIk&t=331s").t).toBe(331);
    expect(parseYouTube("https://youtu.be/a2yHORIkYIk?t=331").t).toBe(331);
    expect(parseYouTube("https://youtu.be/a2yHORIkYIk?t=1h2m3s").t).toBe(3723);
    expect(parseYouTube("https://youtu.be/a2yHORIkYIk?t=oops").t).toBe(0);
  });

  it("reads playlists, videos in playlists and channels", () => {
    expect(parseYouTube("https://www.youtube.com/playlist?list=PLabc123")).toEqual({
      kind: "playlist",
      list: "PLabc123",
    });
    expect(parseYouTube("https://www.youtube.com/watch?v=a2yHORIkYIk&list=PLabc123")).toMatchObject(
      { kind: "video+list", id: "a2yHORIkYIk", list: "PLabc123" },
    );
    expect(parseYouTube("https://www.youtube.com/@somebody")).toEqual({
      kind: "channel",
      channel: "@somebody",
    });
    expect(parseYouTube("https://www.youtube.com/channel/UCabcdefghijklmnopqrstuv/videos")).toEqual(
      { kind: "channel", channel: "channel/UCabcdefghijklmnopqrstuv" },
    );
  });

  it("rejects what is not a YouTube video", () => {
    for (const link of [
      "",
      "not a link",
      "http://youtu.be/a2yHORIkYIk",
      "https://example.com/watch?v=a2yHORIkYIk",
      "https://youtube.com.evil.example/watch?v=a2yHORIkYIk",
      "https://www.youtube.com/watch?v=short",
      "https://www.youtube.com/",
      "https://user:pw@www.youtube.com/watch?v=a2yHORIkYIk",
      "https://www.youtube.com/watch?v=a2yHORIkYIk&list=bad list",
    ]) {
      const parsed = parseYouTube(link);
      expect(parsed === null || parsed.kind === "video" || parsed.kind === "video+list").toBe(true);
      if (!/list=bad/u.test(link)) expect(parsed).toBeNull();
    }
    expect(parseYouTube("https://www.youtube.com/watch?v=a2yHORIkYIk&list=bad list").kind).toBe(
      "video",
    );
  });
});

describe("sharedLink", () => {
  it("prefers url, then the first https link in text", () => {
    expect(sharedLink(new URLSearchParams({ url: "https://youtu.be/a2yHORIkYIk" }))).toBe(
      "https://youtu.be/a2yHORIkYIk",
    );
    expect(
      sharedLink(new URLSearchParams({ text: "Listen to this https://youtu.be/a2yHORIkYIk now" })),
    ).toBe("https://youtu.be/a2yHORIkYIk");
    expect(sharedLink(new URLSearchParams({ url: "javascript:alert(1)" }))).toBeNull();
    expect(sharedLink(new URLSearchParams())).toBeNull();
  });
});

describe("serverOrigin and secureUrl", () => {
  it("accepts a domain or a front-page link", () => {
    expect(serverOrigin("relay.example.com")).toBe("https://relay.example.com");
    expect(serverOrigin(" https://relay.example.com/ ")).toBe("https://relay.example.com");
    expect(serverOrigin("relay.example.com:8443")).toBe("https://relay.example.com:8443");
  });
  it("accepts plain http only for this device", () => {
    expect(serverOrigin("http://localhost:8787")).toBe("http://localhost:8787");
    expect(serverOrigin("http://127.0.0.1:8787")).toBe("http://127.0.0.1:8787");
    expect(serverOrigin("http://relay.example.com")).toBeNull();
    expect(secureUrl("http://192.168.1.5")).toBeNull();
  });
  it("rejects paths, users and queries", () => {
    for (const bad of [
      "https://relay.example.com/path",
      "https://u:p@relay.example.com",
      "https://relay.example.com/?x=1",
      "no-dot",
      "",
    ]) {
      expect(serverOrigin(bad)).toBeNull();
    }
  });
});

describe("normalizeLink", () => {
  it("takes the link out of words, upgrades http and adds a missing scheme", () => {
    expect(normalizeLink("Cool song https://youtu.be/a2yHORIkYIk?t=5 so good")).toBe(
      "https://youtu.be/a2yHORIkYIk?t=5",
    );
    expect(normalizeLink("http://youtu.be/a2yHORIkYIk")).toBe("https://youtu.be/a2yHORIkYIk");
    expect(normalizeLink("youtu.be/a2yHORIkYIk")).toBe("https://youtu.be/a2yHORIkYIk");
    expect(normalizeLink("www.youtube.com/watch?v=a2yHORIkYIk")).toBe(
      "https://www.youtube.com/watch?v=a2yHORIkYIk",
    );
    expect(normalizeLink("  m.youtube.com/@somebody ")).toBe("https://m.youtube.com/@somebody");
  });
  it("leaves anything else for the caller to reject", () => {
    expect(normalizeLink("just words")).toBe("just words");
    expect(normalizeLink("example.com/x")).toBe("example.com/x");
    expect(normalizeLink(undefined)).toBe("");
    expect(parseYouTube(normalizeLink("Listen: youtu.be/a2yHORIkYIk"))).toBeNull(); // not at the start: words, no link
  });
});

describe("startOffset and clock", () => {
  it("parses and formats", () => {
    expect(startOffset("90")).toBe(90);
    expect(clock(65)).toBe("1:05");
    expect(clock(3725)).toBe("1:02:05");
    expect(clock(Number.NaN)).toBe("0:00");
  });
});
