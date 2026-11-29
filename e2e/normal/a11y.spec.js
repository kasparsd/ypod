import { expect, test } from "@playwright/test";
import { audioState, load, open, SONG, TOKEN, waitForPlaying } from "../helpers.js";

const focused = (page) =>
  page.evaluate(
    () => document.activeElement?.getAttribute("data-action") ?? document.activeElement?.tagName,
  );

test("reading a link announces it and moves focus to Play; Play moves focus to the player", async ({
  page,
  baseURL,
}) => {
  await open(page, baseURL);
  await load(page, SONG);
  await expect(page.getByRole("status")).toHaveText("Loaded First song by Alice Audio.");
  expect(await focused(page)).toBe("play");
  await page.keyboard.press("Enter"); // the keyboard alone gets from the card to the player
  await waitForPlaying(page);
  expect(await focused(page)).toBe("toggle");
  await expect(page).toHaveTitle("First song · ypod");

  await load(page, "https://youtu.be/bbbbbbbbbbb");
  await page.locator("button[data-action=enqueue]").click();
  expect(await focused(page)).toBe("toggle");
});

test("Load is the one filled button until a card shows, then Play is", async ({
  page,
  baseURL,
}) => {
  await open(page, baseURL);
  const filled = (action) =>
    page
      .locator(`button[data-action=${action}]`)
      .evaluate((el) => el.classList.contains("primary"));
  await page.getByLabel("YouTube link").fill(SONG);
  expect(await filled("load")).toBe(true);
  await page.locator("button[data-action=load]").click();
  await expect(page.locator("section.target")).toBeVisible();
  expect(await filled("load")).toBe(false);
  expect(await filled("play")).toBe(true);
  await page.locator("button[data-action=play]").click();
  await expect(page.getByLabel("YouTube link")).toHaveValue(""); // the old link is not left behind
});

test("links are read as people write them: in words, without a scheme, over http, pasted", async ({
  page,
  baseURL,
}) => {
  await open(page, baseURL);
  for (const text of [
    "Cool song https://youtu.be/aaaaaaaaaaa so good",
    "youtu.be/aaaaaaaaaaa",
    "http://youtu.be/aaaaaaaaaaa",
  ]) {
    await load(page, text);
    await expect(page.locator("section.target")).toContainText("First song");
    await page.locator("button[data-action=dismiss]").click();
  }
  // pasting into the field opens it at once, without pressing Load
  await page.getByLabel("YouTube link").fill("https://www.youtube.com/watch?v=bbbbbbbbbbb");
  await page
    .getByLabel("YouTube link")
    .evaluate((el) => el.dispatchEvent(new ClipboardEvent("paste", { bubbles: true })));
  await expect(page.locator("section.target")).toContainText("Second song");
});

test("Next on the last item stops and says so; the finished queue is not offered again", async ({
  page,
  baseURL,
}) => {
  await open(page, baseURL);
  await load(page, SONG);
  await page.locator("button[data-action=play]").click();
  await waitForPlaying(page);
  await page.locator("button[data-action=advance]").click();
  await expect(page.getByRole("status")).toContainText("Finished");
  expect((await audioState(page)).paused).toBe(true);
  await expect(page.locator("button[data-action=toggle]")).toHaveAccessibleName("Play");
  await page.reload();
  await expect(page.locator("main[data-ready=true]")).toBeVisible();
  await expect(page.locator("button[data-action=continue]")).toHaveCount(0);
});

test("Previous on the first item restarts it", async ({ page, baseURL }) => {
  await open(page, baseURL);
  await load(page, SONG);
  await page.locator("button[data-action=play]").click();
  await waitForPlaying(page, 1.2);
  await page.locator("button[data-action=previous]").click();
  await expect.poll(async () => (await audioState(page)).time).toBeLessThan(1);
});

test("when the stream keeps failing, the spinner and Buffering clear and the error says what happened", async ({
  page,
  baseURL,
}) => {
  const w = await open(page, baseURL);
  await load(page, SONG);
  await page.request.get(`${w.good}/_mock/fail-media?n=20`);
  await page.locator("button[data-action=play]").click();
  await expect(page.getByRole("alert")).toContainText(/Can't play this|Playback keeps failing/u, {
    timeout: 20000,
  });
  await expect(page.locator("button[data-action=toggle]")).toHaveAccessibleName("Play");
  await expect(page.locator("main > p[role=status]")).toHaveText("");
});

test("the seek slider says where it is in words", async ({ page, baseURL }) => {
  await open(page, baseURL);
  await load(page, SONG);
  await page.locator("button[data-action=play]").click();
  await waitForPlaying(page);
  await expect(page.getByRole("slider", { name: "Seek" })).toHaveAttribute(
    "aria-valuetext",
    /^\d+:\d\d of 0:08$/u,
  );
  await expect(page.locator("button[data-action=back]")).toHaveAccessibleName("−15 seconds");
});

test("in forced colours the filled button keeps a readable label; at large text the player wraps instead of overflowing", async ({
  page,
  baseURL,
}) => {
  await page.emulateMedia({ forcedColors: "active" });
  await open(page, baseURL);
  expect(
    await page
      .locator("button[data-action=load]")
      .evaluate((el) => getComputedStyle(el).forcedColorAdjust),
  ).toBe("none");

  await load(page, SONG);
  await page.locator("button[data-action=play]").click();
  await waitForPlaying(page);
  for (const px of [32, 48]) {
    await page.evaluate((size) => {
      document.documentElement.style.fontSize = `${size}px`;
    }, px);
    for (const button of await page.locator(".controls > button").all()) {
      const box = await button.boundingBox();
      expect(box.x + box.width, `${px}px text: a control runs off the screen`).toBeLessThanOrEqual(
        390.5,
      );
      expect(box.x).toBeGreaterThanOrEqual(-0.5);
    }
  }
});

test("a focused queue row is never left behind the player", async ({ page, baseURL }) => {
  await open(page, baseURL);
  await load(page, "https://www.youtube.com/playlist?list=PLmock1");
  await page.locator("button[data-action=play]").click();
  await waitForPlaying(page);
  await page.locator("details.up summary").click();
  await page.locator("button[data-action=queue-item]").last().focus();
  const clear = await page.evaluate(() => {
    const row = document.activeElement.getBoundingClientRect();
    return row.bottom <= document.querySelector(".dock").getBoundingClientRect().top + 1;
  });
  expect(clear).toBe(true);
});

test("Settings: the backdrop closes it, the token field takes focus and is the one marked when refused", async ({
  page,
  baseURL,
}) => {
  const w = await open(page, baseURL);
  await page.locator("button[data-action=open-sources]").click();
  await expect(page.getByRole("dialog")).toBeVisible();
  await page.mouse.click(10, 10);
  await expect(page.getByRole("dialog")).toBeHidden();

  await page.locator("button[data-action=open-sources]").click();
  await page.getByLabel("Add a server").fill(w.relay);
  await page.locator("button[data-action=connect]").click();
  await expect(page.getByLabel(/Access token/u)).toBeFocused();
  await page.getByLabel(/Access token/u).fill("wrong-token-wrong");
  await page.locator("button[data-action=connect]").click();
  await expect(page.getByLabel(/Access token/u)).toHaveAttribute("aria-invalid", "true");
  await expect(page.getByLabel("Add a server")).not.toHaveAttribute("aria-invalid", "true");
  await page.getByLabel(/Access token/u).fill(TOKEN);
  await page.locator("button[data-action=connect]").click();
  await expect(page.getByRole("dialog").getByRole("status")).toContainText("Connected to");
  await expect(page.locator("button[data-action=check-source]").first()).toHaveAccessibleName(
    /^Check /u,
  );
});
