import { expect, test } from "@playwright/test";
import { load, open, PLAYLIST, SONG, TOKEN, waitForPlaying, world } from "../helpers.js";

const dockTitle = (page) => page.locator("section.dock .title");

test("a playlist shows its videos; tapping one starts there and queues the rest", async ({
  page,
  baseURL,
}) => {
  await open(page, baseURL);
  await load(page, PLAYLIST);
  const rows = page.locator("section.target button[data-action=pick]");
  await expect(rows).toHaveCount(3);
  await expect(rows.nth(0)).toContainText("First song");
  await expect(rows.nth(0)).toContainText("0:08");
  await expect(page.locator("button[data-action=play]")).toHaveText("Play all");

  await rows.nth(1).click();
  await waitForPlaying(page);
  await expect(dockTitle(page)).toHaveText("Second song");
  await expect(page.locator("details.up summary")).toContainText("1 of 2"); // Second, then Third
});

test("Play all starts at the top with the whole list", async ({ page, baseURL }) => {
  await open(page, baseURL);
  await load(page, PLAYLIST);
  await page.locator("button[data-action=play]").click();
  await waitForPlaying(page);
  await expect(dockTitle(page)).toHaveText("First song");
  await expect(page.locator("details.up summary")).toContainText("1 of 3");
});

test("More from the channel of a loaded video lists its recent videos to choose from", async ({
  page,
  baseURL,
}) => {
  await open(page, baseURL);
  await load(page, SONG);
  await page.locator("button[data-action=more]").click();
  await expect(page.locator("section.target")).toContainText("Recent from Alice Audio");
  await expect(page.locator("section.target button[data-action=pick]")).toHaveCount(3);
  await page.locator("section.target button[data-action=pick]").nth(2).click();
  await waitForPlaying(page);
  await expect(dockTitle(page)).toHaveText("Third song");
});

test("while a video plays, More from its channel browses without stopping it", async ({
  page,
  baseURL,
}) => {
  await open(page, baseURL);
  await load(page, SONG);
  await page.locator("button[data-action=play]").click();
  await waitForPlaying(page);
  const more = page.locator("button[data-action=more-playing]");
  await expect(more).toHaveAccessibleName("More from Alice Audio");
  await more.click();
  await expect(page.locator("section.target")).toContainText("Recent from Alice Audio");
  await expect(more).toHaveCount(0); // not offered while the list is open
  await expect(dockTitle(page)).toHaveText("First song"); // still playing
  await expect(page.locator("button[data-action=next]")).toBeVisible(); // so it can also join the queue
  await page.locator("button[data-action=enqueue]").click();
  await expect(page.getByRole("status")).toContainText("added to the queue");
});

test("the same works through a relay", async ({ page, baseURL }) => {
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
  await load(page, SONG);
  await page.locator("button[data-action=more]").click();
  await expect(page.locator("section.target button[data-action=pick]")).toHaveCount(3);
  await page.locator("section.target button[data-action=pick]").nth(1).click();
  await waitForPlaying(page);
  await expect(dockTitle(page)).toHaveText("Second song");
});

test("More from the channel is a full-width button right under Play, with a chevron, on the card and while playing", async ({
  page,
  baseURL,
}) => {
  await open(page, baseURL);
  await load(page, SONG);
  const play = await page.locator("button[data-action=play]").boundingBox();
  const more = page.locator("button[data-action=more]");
  const box = await more.boundingBox();
  expect(box.y).toBeGreaterThan(play.y + play.height - 1); // directly under Play
  expect(Math.abs(box.width - play.width)).toBeLessThan(2); // as wide as Play
  expect(await more.locator("svg").count()).toBe(1); // the chevron
  expect(await more.evaluate((el) => el.classList.contains("bare"))).toBe(false); // a real button, not quiet text
  await page.locator("button[data-action=play]").click();
  await waitForPlaying(page);
  const playing = page.locator("button[data-action=more-playing]");
  await expect(playing).toBeVisible();
  expect(await playing.evaluate((el) => el.classList.contains("bare"))).toBe(false);
  expect(await playing.locator("svg").count()).toBe(1);
});
