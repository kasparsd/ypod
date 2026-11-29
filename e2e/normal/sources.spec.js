import { expect, test } from "@playwright/test";
import { audioState, load, open, SONG, TOKEN, view, waitForPlaying } from "../helpers.js";

const openSources = async (page) => {
  await page.locator("button[data-action=open-sources]").click();
  await expect(page.getByRole("dialog")).toBeVisible();
};

test("when the first public server is down, the next one plays and the failure is remembered", async ({
  page,
  baseURL,
}) => {
  const w = await open(page, baseURL, {
    pool: [
      `http://localhost:${Number(new URL(baseURL).port) + 3}`,
      `http://localhost:${Number(new URL(baseURL).port) + 2}`,
    ],
  });
  await load(page, SONG);
  await expect(page.locator("section.target")).toContainText("First song");
  expect((await (await page.request.get(`${w.down}/_mock/hits`)).json()).length).toBeGreaterThan(0);
  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem("ypod")));
  expect(Object.keys(saved.bad)).toContain(w.down);
  expect(saved.good).toBe(w.good);
});

test("when every public server is down, it says so and points at Settings", async ({
  page,
  baseURL,
}) => {
  const w = await open(page, baseURL, {
    pool: [`http://localhost:${Number(new URL(baseURL).port) + 3}`],
  });
  await load(page, SONG);
  await expect(page.getByRole("alert")).toContainText("No server could play this");
  expect(await view(page)).toBe("start");
  await page.locator("button[data-action=sources]").click();
  await expect(page.getByRole("dialog")).toBeVisible();
  expect(w.down).toBeTruthy();
});

test("connect a relay with its token, then play through it", async ({ page, baseURL }) => {
  const w = await open(page, baseURL);
  await openSources(page);
  await page.getByLabel("Add a server").fill(w.relay);
  await page.locator("button[data-action=connect]").click();

  const token = page.getByLabel(/Access token/u);
  await expect(token).toBeVisible();
  await token.fill("wrong-token-wrong");
  await page.locator("button[data-action=connect]").click();
  await expect(page.getByRole("dialog").getByRole("alert")).toContainText("refused the token");

  await token.fill(TOKEN);
  await page.locator("button[data-action=connect]").click();
  await expect(page.locator("[data-source]").first().locator("[aria-current=true]")).toHaveCount(1);
  await expect(page.locator("[data-source]").first()).toContainText(new URL(w.relay).host);
  await page.getByRole("button", { name: "Close" }).click();

  await load(page, SONG);
  await expect(page.locator("section.target")).toContainText("First song");
  await page.locator("button[data-action=play]").click();
  await waitForPlaying(page);
  expect((await audioState(page)).src).toContain(`${w.relay}/v1/audio?`);
  // the page never called the Invidious API: only the relay did, for media
  const hits = await (await page.request.get(`${w.good}/_mock/hits`)).json();
  expect(hits.filter((h) => h.startsWith("/api/"))).toEqual([]);
});

test("a relay playlist works too, and a relay survives a reload", async ({ page, baseURL }) => {
  const w = await open(page, baseURL);
  await openSources(page);
  await page.getByLabel("Add a server").fill(w.relay);
  await page.locator("button[data-action=connect]").click();
  await page.getByLabel(/Access token/u).fill(TOKEN);
  await page.locator("button[data-action=connect]").click();
  await expect(page.locator("[data-source]").first()).toContainText(new URL(w.relay).host);
  await page.getByRole("button", { name: "Close" }).click();
  await page.reload();
  await expect(page.locator("main[data-ready=true]")).toBeVisible();
  await openSources(page);
  await expect(page.locator(`[data-source="${w.relay}"] [aria-current=true]`)).toHaveCount(1);
  await page.getByRole("button", { name: "Close" }).click();
  await load(page, "https://www.youtube.com/playlist?list=PLmock1");
  await expect(page.locator("section.target")).toContainText("3 videos");
});

test("an address that is neither a relay nor Invidious is not supported", async ({
  page,
  baseURL,
}) => {
  const w = await open(page, baseURL);
  await openSources(page);
  await page.getByLabel("Add a server").fill(w.web);
  await page.locator("button[data-action=connect]").click();
  await expect(page.getByRole("dialog").getByRole("alert")).toContainText("Server not supported");
});

test("an address that does not answer can't be reached", async ({ page, baseURL }) => {
  await open(page, baseURL);
  await openSources(page);
  await page.getByLabel("Add a server").fill("http://localhost:9");
  await page.locator("button[data-action=connect]").click();
  await expect(page.getByRole("dialog").getByRole("alert")).toContainText("Can't reach the server");
});

test("an address that is not a server name is refused before any request", async ({
  page,
  baseURL,
}) => {
  await open(page, baseURL);
  await openSources(page);
  await page.getByLabel("Add a server").fill("https://example.com/some/path");
  await page.locator("button[data-action=connect]").click();
  await expect(page.getByRole("dialog").getByRole("alert")).toContainText("Not a server address");
});

test("a named Invidious server can be added, chosen and removed", async ({ page, baseURL }) => {
  const w = await open(page, baseURL);
  await openSources(page);
  await page.getByLabel("Add a server").fill(w.good);
  await page.locator("button[data-action=connect]").click();
  const added = page.locator(`[data-source="${w.good}"]`);
  await expect(added.locator("[aria-current=true]")).toHaveCount(1);
  await added.locator("button[data-action=remove-source]").click();
  await page.locator("button[data-action=cancel-remove]").click(); // asked first, and can be declined
  await expect(added).toBeVisible();
  await added.locator("button[data-action=remove-source]").click();
  await page.locator("button[data-action=confirm-remove]").click();
  await expect(page.locator(`[data-source="${w.good}"]`)).toHaveCount(0);
  await expect(page.locator("[data-source=public] [aria-current=true]")).toHaveCount(1);
});

test("a saved relay whose token stops working is reported when playing", async ({
  page,
  baseURL,
}) => {
  const w = await open(page, baseURL, {
    saved: { selected: "RELAY", sources: [] },
  });
  await page.evaluate(
    ({ relay }) => {
      localStorage.setItem(
        "ypod",
        JSON.stringify({
          v: 1,
          selected: relay,
          sources: [
            {
              id: relay,
              type: "relay",
              origin: relay,
              label: "relay",
              token: "stale-token-stale-token",
              health: { ok: true, note: "", at: Date.now() },
            },
          ],
          pool: { ts: Date.now(), list: [] },
          bad: {},
          rate: 1,
          tipDismissed: true,
        }),
      );
    },
    { relay: w.relay },
  );
  await page.reload();
  await expect(page.locator("main[data-ready=true]")).toBeVisible();
  await load(page, SONG);
  await expect(page.getByRole("alert")).toContainText("refused the token");
});
