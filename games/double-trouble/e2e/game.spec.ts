import { type Browser, expect, type Page, test } from "@playwright/test";
import { act, create, expectNoSidewaysScroll, playToEnd } from "./helpers/play";

declare const process: { env: Record<string, string | undefined> };
/** With SHOTS=<folder>: keeps pictures of the interesting moments. */
const shot = async (p: Page, name: string) => {
  const dir = process.env.SHOTS;
  if (!dir) return;
  await p.waitForTimeout(600);
  await p.screenshot({ path: `${dir}/${p.viewportSize()?.width}-${name}.png` });
};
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

/** Ana's room with one computer player; Ben joins from the list. */
async function twoAtTable(page: Page, browser: Browser) {
  const name = room();
  await create(page, { name: "Ana", room: name, players: 4, cpus: 1 });
  await expect(page.getByRole("heading", { name })).toBeVisible();
  const other = await browser.newContext({ viewport: page.viewportSize() });
  const ben = await other.newPage();
  await ben.goto("/");
  await ben
    .getByRole("button", { name: new RegExp(name) })
    .first()
    .click();
  await ben.getByLabel("Your name").fill("Ben");
  return { other, ben };
}

test("two people and a computer: join, play, rematch", async ({ page, browser }) => {
  const { other, ben } = await twoAtTable(page, browser);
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

test("between games: new name and avatar, then the table moves to another game", async ({
  page,
  browser,
}) => {
  const { other, ben } = await twoAtTable(page, browser);
  await ben.getByLabel("Password", { exact: true }).fill("tiger22");
  await ben.getByRole("button", { name: "Join", exact: true }).last().click();
  await page.getByRole("button", { name: "Start game" }).click();
  await expect(ben.locator(".g-game")).toBeVisible();
  await playToEnd([page, ben]);
  for (const p of [page, ben]) await p.getByTestId("rv-show").click();

  // Ana changes her name on the results; Ben sees it at once.
  await page.getByRole("button", { name: "Change name or avatar" }).click();
  await page.getByLabel("Your name").fill("Anouk");
  await expect(ben.locator(".g-results-card")).toContainText("Anouk");
  await expectNoSidewaysScroll(page);
  await shot(page, "results-edit");
  await page.getByRole("button", { name: "Rematch" }).click();

  // Ben changes both in the popup; the answer stays in reach.
  const popup = ben.getByRole("dialog", { name: "Rematch" });
  await expect(popup).toContainText("Anouk wants a rematch");
  await shot(ben, "popup");
  await popup.getByRole("button", { name: "Change name or avatar" }).click();
  await popup.getByLabel("Your name").fill("Anouk");
  await expect(popup).toContainText("already has that name");
  await popup.getByLabel("Your name").fill("Boz");
  await popup
    .locator("label", { has: ben.getByRole("radio", { name: /dancing cat/ }) })
    .first()
    .click();
  await expect(popup.getByRole("button", { name: "Accept rematch" })).toBeInViewport({ ratio: 1 });
  await expectNoSidewaysScroll(ben);
  await shot(ben, "popup-edit");

  // Ben proposes the other game instead; Ana looks first, then says yes.
  await popup.getByRole("button", { name: "Play Twin Trouble instead" }).click();
  const asked = page.getByRole("dialog", { name: "Rematch" });
  await expect(asked).toContainText("Boz wants to play Twin Trouble next");
  await shot(page, "switch");
  await page.keyboard.press("Escape");
  await expect(asked).toHaveCount(0);
  await page.getByRole("button", { name: "Rematch" }).click();
  const before = page.url();
  await asked.getByRole("button", { name: "Let's play" }).click();
  for (const p of [page, ben]) {
    await expect(p).not.toHaveURL(before);
    await expect(p.locator(".g-code")).toContainText("Round 1", { timeout: 20_000 });
  }
  await expect(page.getByRole("button", { name: "You: Anouk" })).toBeVisible();
  await expect(page.locator(".g-game")).toContainText("Boz");
  await expect(ben.getByRole("button", { name: "You: Boz" })).toBeVisible();
  await expect(ben.locator(".g-game")).toContainText("Anouk");
  expect(new URL(page.url()).hash).toBe(new URL(ben.url()).hash);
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
