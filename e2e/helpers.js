import { expect } from "@playwright/test";

export const SONG = "https://www.youtube.com/watch?v=aaaaaaaaaaa";
export const PLAYLIST = "https://www.youtube.com/playlist?list=PLmock1";
export const TOKEN = "secret-token-1234";

/** The mock world's origins, from the page's own port. */
export function world(baseURL) {
  const base = Number(new URL(baseURL).port);
  const at = (port) => `http://localhost:${port}`;
  return {
    app: at(base),
    relay: at(base + 1),
    good: at(base + 2),
    down: at(base + 3),
    web: at(base + 4),
  };
}

/**
 * Opens the page with the public pool pointed at the mock servers (so nothing goes to the real
 * directory) and the real default server blocked.
 */
export async function open(page, baseURL, { pool, path = "/", saved } = {}) {
  const w = world(baseURL);
  const state = {
    v: 1,
    selected: "public",
    sources: [],
    bad: {},
    rate: 1,
    tipDismissed: true,
    ...saved,
    pool: { ts: Date.now(), list: pool ?? [w.good] },
  };
  await page.route("https://yt.chocolatemoo53.com/**", (route) => route.abort());
  await page.route("https://api.invidious.io/**", (route) => route.abort());
  await page.addInitScript((value) => {
    if (!localStorage.getItem("ypod")) localStorage.setItem("ypod", JSON.stringify(value));
  }, state);
  for (const origin of [w.good, w.down, w.relay])
    await page.request.get(`${origin}/_mock/reset`).catch(() => {});
  await page.goto(path);
  await expect(page.locator("main[data-ready=true]")).toBeVisible();
  return w;
}

export const audioState = (page) =>
  page.evaluate(() => {
    const a = document.getElementById("audio");
    return {
      paused: a.paused,
      time: a.currentTime,
      src: a.currentSrc || a.src,
      rate: a.playbackRate,
    };
  });

export const waitForPlaying = (page, seconds = 0.5) =>
  expect
    .poll(async () => (await audioState(page)).time, { timeout: 15000 })
    .toBeGreaterThan(seconds);

export async function load(page, link) {
  await page.getByLabel("YouTube link").fill(link);
  await page.locator("button[data-action=load]").click();
}

export const view = (page) => page.locator("main").getAttribute("data-view");
