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
  await expect(page.locator(".pill")).toHaveText("");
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

test("the queue can be trimmed: remove one item, or clear what's up next", async ({
  page,
  baseURL,
}) => {
  await open(page, baseURL);
  await load(page, "https://www.youtube.com/playlist?list=PLmock1");
  await page.locator("button[data-action=play]").click();
  await waitForPlaying(page);
  await page.locator("details.up summary").click();
  await expect(page.locator("button[data-action=queue-item]")).toHaveCount(3);
  await expect(page.locator("button[data-action=queue-remove]")).toHaveCount(2); // never the one playing
  await page.getByRole("button", { name: "Remove Second song from the queue" }).click();
  await expect(page.locator("button[data-action=queue-item]")).toHaveCount(2);
  await expect(page.getByRole("status")).toContainText("Removed from the queue");
  await page.locator("button[data-action=queue-clear]").click();
  await expect(page.locator("details.up")).toHaveCount(0); // one item left: no queue to show
  await expect(page.locator("section.dock .title")).toHaveText("First song");
});

test("sharing help is always there, collapsed, the same on every screen; the phone only decides the order", async ({
  browser,
  baseURL,
}) => {
  const IPHONE =
    "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1";
  const ANDROID =
    "Mozilla/5.0 (Linux; Android 15; Pixel 9) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Mobile Safari/537.36";
  for (const [userAgent, first] of [
    [IPHONE, "apple"],
    [ANDROID, "android"],
    [undefined, "apple"],
  ]) {
    const context = await browser.newContext({ userAgent });
    const page = await context.newPage();
    await open(page, baseURL);
    const items = page.locator("section[aria-label=Help] > details");
    await expect(items).toHaveCount(2);
    await expect(items.first()).toHaveAttribute("data-platform", first);
    for (const item of await items.all()) expect(await item.evaluate((el) => el.open)).toBe(false); // collapsed
    await items.locator("summary").first().click();
    await expect(page.locator("details[data-platform=apple]")).toContainText(
      first === "apple" ? "Paste" : "",
    );
    await context.close();
  }
});

test("the sharing help stays through loading a link and playing", async ({ page, baseURL }) => {
  await open(page, baseURL);
  const help = page.locator("section[aria-label=Help] > details");
  await expect(help).toHaveCount(2);
  await load(page, SONG);
  await expect(page.locator("section.target")).toBeVisible();
  await expect(help).toHaveCount(2);
  await page.locator("button[data-action=play]").click();
  await waitForPlaying(page);
  await expect(help).toHaveCount(2);
  await expect(
    page.getByRole("group").filter({ hasText: "How do I share a link from Android?" }),
  ).toHaveCount(1);
});

test("the page follows the phone's text size and asks for more contrast when told to", async ({
  page,
  baseURL,
}) => {
  await open(page, baseURL);
  await expect(page.locator("meta[name=text-scale]")).toHaveAttribute("content", "scale");
  const line = () =>
    page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue("--line"));
  const normal = await line();
  await page.emulateMedia({ contrast: "more" });
  expect(await line()).not.toBe(normal);
});

test("notices are pills over the page: fixed, above the player, and they take no room", async ({
  page,
  baseURL,
}) => {
  await open(page, baseURL);
  await load(page, SONG);
  const pill = page.locator(".pill");
  await expect(pill).toContainText("Loaded First song");
  expect(await pill.evaluate((el) => getComputedStyle(el).position)).toBe("fixed");
  const heightWith = await page.evaluate(() => document.documentElement.scrollHeight);
  await expect(pill).toHaveText("", { timeout: 8000 }); // a result goes by itself
  expect(await page.evaluate(() => document.documentElement.scrollHeight)).toBe(heightWith); // and nothing moved

  await page.locator("button[data-action=play]").click();
  await waitForPlaying(page);
  await load(page, "https://youtu.be/bbbbbbbbbbb");
  await page.locator("button[data-action=enqueue]").click();
  await expect(pill).toContainText("added to the queue");
  const [p, dock] = await Promise.all([pill.boundingBox(), page.locator(".dock").boundingBox()]);
  expect(p.y + p.height).toBeLessThanOrEqual(dock.y + 1); // above the player, not on it
});

test("nothing jumps while a link loads: the field keeps its size and a placeholder holds the card's place", async ({
  page,
  baseURL,
}) => {
  await open(page, baseURL);
  await page.route("**/api/v1/videos/**", async (route) => {
    await new Promise((r) => setTimeout(r, 900));
    await route.continue();
  });
  const rect = (selector) =>
    page
      .locator(selector)
      .first()
      .evaluate((el) => {
        const b = el.getBoundingClientRect();
        return {
          x: Math.round(b.x),
          y: Math.round(b.y),
          w: Math.round(b.width),
          h: Math.round(b.height),
        };
      });
  // widths depend on the font, so also pin what decides them: the weight must not change between states
  const weight = () =>
    page.locator("[data-action=load]").evaluate((el) => getComputedStyle(el).fontWeight);
  const weightBefore = await weight();
  const before = {
    load: await rect("[data-action=load]"),
    field: await rect(".field"),
    label: await rect("label[for=link]"),
  };
  await page.getByLabel("YouTube link").fill(SONG);
  await page.locator("button[data-action=load]").click();
  await expect(page.locator("[data-loading]")).toBeVisible();
  const during = {
    load: await rect("[data-action=load]"),
    field: await rect(".field"),
    label: await rect("label[for=link]"),
  };
  expect(during).toEqual(before); // the form didn't move or resize while loading
  const holder = await rect("[data-loading]");
  await expect(page.locator("section.target")).toBeVisible();
  await expect(page.locator("[data-loading]")).toHaveCount(0);
  const card = await rect("section.target");
  expect(card.y).toBe(holder.y); // the card arrives where the placeholder was
  expect(Math.abs(card.h - holder.h)).toBeLessThan(40); // and about as tall
  expect(await rect("[data-action=load]")).toEqual(before.load);
  expect(await weight()).toBe(weightBefore); // filled before, outlined after: the same weight, so the same width
});
