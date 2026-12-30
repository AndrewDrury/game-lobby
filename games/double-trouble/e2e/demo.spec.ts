import { expect, test } from "@playwright/test";
import { expectNoSidewaysScroll } from "./helpers/play";

/** Every situation of the demo page opens without an error, with three and with eight players. */
test("the demo page shows every situation", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto("/?demo");
  const ids = await page.evaluate(() =>
    [...document.querySelectorAll<HTMLElement>("[data-scenario]")].map((b) => b.dataset.scenario),
  );
  expect(ids.length).toBeGreaterThan(30);
  for (const id of ids) {
    for (const players of [3, 8]) {
      await page.goto(`/?demo&play=${id}&players=${players}&speed=6`);
      await expect(page.locator(".g-game")).toBeVisible();
      await expectNoSidewaysScroll(page);
    }
  }
  expect(errors).toEqual([]);
});
