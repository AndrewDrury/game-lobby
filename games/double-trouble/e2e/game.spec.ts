import { expect, test } from "@playwright/test";
import { act, create, expectNoSidewaysScroll, playToEnd } from "./helpers/play";

const room = () => `Room ${Math.floor(Math.random() * 1e6)}`;

test("against the computer: a whole game, the results, the statistics", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto("/");
  await page.getByRole("button", { name: "Play against the computer" }).click();
  await expect(page.locator(".g-game")).toBeVisible();
  await expectNoSidewaysScroll(page);
  await playToEnd([page]);
  await page.getByTestId("rv-show").click();
  await expect(page.locator(".g-results-card .g-winner")).toBeVisible();
  await expectNoSidewaysScroll(page);
  const stored = await page.evaluate(() => localStorage.getItem("doubleTrouble:history") ?? "");
  expect(stored).toContain('"result"');
  expect(errors).toEqual([]);
});

test("two people and a computer: join, play, rematch", async ({ page, browser }) => {
  const name = room();
  await create(page, { name: "Ana", room: name, players: 4, cpus: 1 });
  await expect(page.getByRole("heading", { name })).toBeVisible();

  const other = await browser.newContext();
  const ben = await other.newPage();
  await ben.goto("/");
  await ben
    .getByRole("button", { name: new RegExp(name) })
    .first()
    .click();
  await ben.getByLabel("Your name").fill("Ben");
  await ben.getByLabel("Password", { exact: true }).fill("wrong-one");
  await ben.getByRole("button", { name: "Join", exact: true }).last().click();
  await expect(ben.getByText("Wrong password.")).toBeInViewport();
  await ben.getByLabel("Password", { exact: true }).fill("tiger22");
  await ben.getByRole("button", { name: "Join", exact: true }).last().click({ timeout: 10_000 });
  await expect(ben.getByText("Waiting for the host to start…")).toBeVisible();

  await page.getByRole("button", { name: "Start game" }).click();
  await expect(ben.locator(".g-game")).toBeVisible();
  await playToEnd([page, ben]);

  await page.locator(".rv").getByRole("button", { name: "Rematch" }).click();
  await ben.getByRole("button", { name: "Accept rematch" }).click();
  for (const p of [page, ben]) {
    await expect(p.locator(".g-over")).toHaveCount(0);
    await expect(p.locator(".g-code")).toContainText("Round 1");
  }
  await expect.poll(async () => (await act(page)) || (await act(ben))).toBe(true);
  await other.close();
});

test("the connection drops: buttons off, then the same game goes on", async ({ page, context }) => {
  await create(page, { name: "Ana", room: room(), players: 3, cpus: 2 });
  await page.getByRole("button", { name: "Start game" }).click();
  const draw = page.locator(".g-draw, .op-pick, .cd-pick").first();
  await expect(draw).toBeEnabled();
  await context.setOffline(true);
  await expect(page.getByTestId("turn-banner")).toContainText("Reconnecting");
  await expect(draw).toBeDisabled();
  await context.setOffline(false);
  await expect(draw).toBeEnabled();
});
