import { expect, test } from "@playwright/test";
import { audioState, load, open, PLAYLIST, SONG, view, waitForPlaying } from "../helpers.js";

test("paste a link, load it, play it", async ({ page, baseURL }) => {
  const w = await open(page, baseURL);
  expect(await view(page)).toBe("start");
  await load(page, SONG);

  const card = page.locator("section.target");
  await expect(card).toContainText("First song");
  await expect(card).toContainText("Alice Audio");
  expect((await audioState(page)).paused).toBe(true); // loading plays nothing

  await page.locator("button[data-action=play]").click();
  await waitForPlaying(page);
  expect(await view(page)).toBe("playing");
  expect((await audioState(page)).src).toContain(`${w.good}/media/`);
  await expect(page.locator("section.dock .title")).toHaveText("First song");
  await expect(page.locator("button[data-action=toggle]")).toHaveAccessibleName("Pause");

  await page.locator("button[data-action=toggle]").click();
  await expect(page.locator("button[data-action=toggle]")).toHaveAccessibleName("Play");
  expect((await audioState(page)).paused).toBe(true);
});

test("a shared link opens loaded but does not play, and leaves the address clean", async ({
  page,
  baseURL,
}) => {
  await open(page, baseURL, { path: `/?url=${encodeURIComponent(`${SONG}&t=2s`)}&via=shortcut` });
  await expect(page.locator("section.target")).toContainText("First song");
  await expect(page.locator("section.target")).toContainText("Starts at 0:02");
  expect(new URL(page.url()).search).toBe("");
  expect((await audioState(page)).paused).toBe(true);
  await page.locator("button[data-action=play]").click();
  await waitForPlaying(page, 2.2);
});

test("an Android share puts the link in text, among words", async ({ page, baseURL }) => {
  await open(page, baseURL, {
    path: `/?title=Song&text=${encodeURIComponent(`Listen to this ${SONG} now`)}`,
  });
  await expect(page.locator("section.target")).toContainText("First song");
});

test("a link that is not YouTube says so and asks nothing of any server", async ({
  page,
  baseURL,
}) => {
  const w = await open(page, baseURL);
  await load(page, "https://example.com/watch?v=aaaaaaaaaaa");
  await expect(page.getByRole("alert")).toContainText("Not a YouTube link");
  expect(await view(page)).toBe("start");
  expect(await (await page.request.get(`${w.good}/_mock/hits`)).json()).toEqual([]);

  await load(page, "just some words");
  await expect(page.getByRole("alert")).toContainText("Not a link");
});

test("a playlist plays in order, and the queue can be walked", async ({ page, baseURL }) => {
  await open(page, baseURL);
  await load(page, PLAYLIST);
  const card = page.locator("section.target");
  await expect(card).toContainText("Mock playlist");
  await expect(card).toContainText("3 videos");
  await page.locator("button[data-action=play]").click();
  await waitForPlaying(page);
  await expect(page.locator("section.dock .title")).toHaveText("First song");
  await page.locator("button[data-action=advance]").click();
  await expect(page.locator("section.dock .title")).toHaveText("Second song");
  await waitForPlaying(page);
  await page.locator("details.up summary").click();
  await page.locator("button[data-action=queue-item]").nth(2).click();
  await expect(page.locator("section.dock .title")).toHaveText("Third song");
});

test("a channel loads as a list of its videos", async ({ page, baseURL }) => {
  await open(page, baseURL);
  await load(page, "https://www.youtube.com/@mock");
  await expect(page.locator("section.target")).toContainText("3 videos");
  await expect(page.locator("section.target")).toContainText("Channel");
});

test("with something playing, a new link can play next or join the queue", async ({
  page,
  baseURL,
}) => {
  await open(page, baseURL);
  await load(page, SONG);
  await page.locator("button[data-action=play]").click();
  await waitForPlaying(page);
  await load(page, "https://youtu.be/bbbbbbbbbbb");
  await expect(page.locator("button[data-action=next]")).toBeVisible();
  await page.locator("button[data-action=enqueue]").click();
  await expect(page.getByRole("status")).toContainText("added to the queue");
  await page.locator("details.up summary").click();
  await expect(page.locator("button[data-action=queue-item]")).toHaveCount(2);
});

test("the speed button cycles and the choice is kept", async ({ page, baseURL }) => {
  await open(page, baseURL);
  await load(page, SONG);
  await page.locator("button[data-action=play]").click();
  await waitForPlaying(page);
  await page.getByLabel("Playback speed").selectOption("1.25");
  expect((await audioState(page)).rate).toBe(1.25);
  await page.reload();
  await expect(page.locator("main[data-ready=true]")).toBeVisible();
  await load(page, SONG);
  await page.locator("button[data-action=play]").click();
  await waitForPlaying(page);
  expect((await audioState(page)).rate).toBe(1.25);
});

test("a stream that fails is asked for again and keeps playing", async ({ page, baseURL }) => {
  const w = await open(page, baseURL);
  await load(page, SONG);
  await page.request.get(`${w.good}/_mock/fail-media?n=1`);
  await page.locator("button[data-action=play]").click();
  await waitForPlaying(page);
  const hits = await (await page.request.get(`${w.good}/_mock/hits`)).json();
  expect(hits.filter((h) => h.startsWith("/api/v1/videos/")).length).toBeGreaterThanOrEqual(2);
});

test("it picks up where you left off after a reload", async ({ page, baseURL }) => {
  await open(page, baseURL);
  await load(page, SONG);
  await page.locator("button[data-action=play]").click();
  await waitForPlaying(page, 1.5);
  await page.locator("button[data-action=toggle]").click(); // pausing saves the place
  await page.reload();
  await expect(page.locator("main[data-ready=true]")).toBeVisible();
  await expect(page.locator("section[aria-label='Continue listening']")).toContainText(
    "First song",
  );
  await page.locator("button[data-action=continue]").click();
  await expect
    .poll(async () => (await audioState(page)).time, { timeout: 15000 })
    .toBeGreaterThan(1.5);
});
