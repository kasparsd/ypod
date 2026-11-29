import { expect, test } from "@playwright/test";
import { audioState, load, open, SONG, TOKEN, waitForPlaying } from "../helpers.js";

// The production build under its Content Security Policy: everything works and the browser blocks
// nothing, including audio from a relay beside the browser.

test("the built page plays and connects a relay without a single policy violation", async ({
  page,
  baseURL,
}) => {
  const problems = [];
  page.on("console", (message) => {
    if (message.type() === "error" || /Content Security Policy|Trusted Type/iu.test(message.text()))
      problems.push(message.text());
  });
  page.on("pageerror", (error) => problems.push(String(error)));
  await page.addInitScript(() => {
    document.addEventListener("securitypolicyviolation", (event) =>
      console.error(`CSP: ${event.violatedDirective} ${event.blockedURI}`),
    );
  });

  const w = await open(page, baseURL);
  await load(page, SONG);
  await page.locator("button[data-action=play]").click();
  await waitForPlaying(page);

  await page.locator("button[data-action=open-sources]").click();
  await page.getByLabel("Add a server").fill(w.relay);
  await page.locator("button[data-action=connect]").click();
  await page.getByLabel(/Access token/u).fill(TOKEN);
  await page.locator("button[data-action=connect]").click();
  await expect(page.locator("[data-source]").first()).toContainText(new URL(w.relay).host);
  await page.getByRole("button", { name: "Close" }).click();

  await load(page, "https://youtu.be/bbbbbbbbbbb");
  await page.locator("button[data-action=play]").click();
  await waitForPlaying(page);
  expect((await audioState(page)).src).toContain("/v1/audio?");
  expect(problems.filter((text) => !/Failed to load resource/u.test(text))).toEqual([]);
});

test("the manifest can be a share target and the page keeps no inline script", async ({
  page,
  baseURL,
}) => {
  await open(page, baseURL);
  const manifest = await (await page.request.get("/manifest.webmanifest")).json();
  expect(manifest.share_target.params.url).toBe("url");
  expect(await page.locator("script:not([src])").count()).toBe(0);
});
