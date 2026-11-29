import { expect, test } from "@playwright/test";
import {
  audioState,
  load,
  open,
  PLAYLIST,
  SONG,
  TOKEN,
  waitForPlaying,
  world,
} from "../helpers.js";

test("first run says what it needs: the free servers are often down, and where to fix that", async ({
  page,
  baseURL,
}) => {
  await open(page, baseURL);
  const hint = page.locator("[data-hint=relay]");
  await expect(hint).toContainText("Free servers are often down");
  await hint.getByRole("button", { name: "Connect your own relay" }).click();
  await expect(page.getByRole("dialog")).toBeVisible();
});

test("once a relay is connected, the first-run hint is gone", async ({ page, baseURL }) => {
  const w = world(baseURL);
  await open(page, baseURL, {
    saved: {
      selected: w.relay,
      sources: [
        {
          id: w.relay,
          type: "relay",
          origin: w.relay,
          label: "relay",
          token: TOKEN,
          health: { ok: true, note: "", at: Date.now() },
        },
      ],
    },
  });
  await expect(page.locator("[data-hint=relay]")).toHaveCount(0);
});

test("when no free server works, the error leads with the relay", async ({ page, baseURL }) => {
  const port = Number(new URL(baseURL).port);
  await open(page, baseURL, { pool: [`http://localhost:${port + 3}`] });
  await load(page, SONG);
  await expect(page.getByRole("alert")).toContainText("No server could play this");
  await expect(page.locator(".problem .row button").first()).toHaveAttribute(
    "data-action",
    "sources",
  );
  await page.locator(".problem summary").click();
  await expect(page.locator(".problem li").first()).toContainText("connect your own relay");
});

test("a deleted video is the video's problem: it says so and leaves the servers alone", async ({
  page,
  baseURL,
}) => {
  await open(page, baseURL);
  await load(page, "https://youtu.be/zzzzzzzzzzz"); // the mock answers 404 for a video it does not have
  await expect(page.getByRole("alert")).toContainText("isn't available");
  expect(await page.getByRole("alert").locator("button[data-action=retry]").count()).toBe(0); // retrying changes nothing
  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem("ypod")));
  expect(saved.bad).toEqual({}); // no server was marked bad for it
  await load(page, SONG); // and the next link works at once
  await expect(page.locator("section.target")).toContainText("First song");
});

test("while a channel is being read, 'More from' can't be pressed again", async ({
  page,
  baseURL,
}) => {
  await open(page, baseURL);
  await load(page, SONG);
  await page.locator("button[data-action=play]").click();
  await waitForPlaying(page);
  await page.route("**/api/v1/channels/**", async (route) => {
    await new Promise((r) => setTimeout(r, 1500));
    await route.continue();
  });
  const more = page.locator("button[data-action=more-playing]");
  await more.click();
  await expect(more).toBeDisabled();
  await expect(page.locator("section.target")).toBeVisible();
});

test("the next track is looked up while this one plays, so moving on needs no request", async ({
  page,
  baseURL,
}) => {
  const w = await open(page, baseURL);
  await load(page, PLAYLIST);
  await page.locator("button[data-action=play]").click();
  await waitForPlaying(page);
  const hits = async () =>
    (await (await page.request.get(`${w.good}/_mock/hits`)).json()).filter(
      (h) => h === "/api/v1/videos/bbbbbbbbbbb",
    );
  await expect.poll(async () => (await hits()).length, { timeout: 8000 }).toBe(1); // asked before it was needed
  await page.locator("button[data-action=advance]").click();
  await expect(page.locator("section.dock .title")).toHaveText("Second song");
  await waitForPlaying(page);
  expect((await hits()).length).toBe(1); // moving on used what was already known
  expect((await audioState(page)).src).toContain("/media/bbbbbbbbbbb");
});
