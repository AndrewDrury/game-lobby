import { expect, type Page } from "@playwright/test";

/** One step for whatever the game asks of this player; false when it asks nothing. */
export async function act(page: Page): Promise<boolean> {
  return page.evaluate(() => {
    const free = (sel: string) =>
      [...document.querySelectorAll<HTMLButtonElement>(sel)].filter((b) => !b.disabled);
    const next = free("[data-testid=round-sheet] .btn-primary")[0];
    if (next) {
      next.click();
      return true;
    }
    const swap = free(".ch .btn-primary:not([data-choice])")[0];
    if (swap) {
      swap.click();
      return true;
    }
    // A swap needs a second card of another player: skip what is picked already.
    const picked = document.querySelector(".cd-pick.is-on")?.closest("[data-line]");
    const option = free("[data-choice]:not(.is-on)").find((b) => !picked?.contains(b));
    if (option) {
      option.click();
      return true;
    }
    const cards = document.querySelectorAll("[data-testid=my-line] .cd").length;
    const stay = free(".g-stay")[0];
    const button = stay && cards >= 3 ? stay : free(".g-draw")[0];
    button?.click();
    return button !== undefined;
  });
}

/** Every player keeps playing until the results are on every screen. */
export async function playToEnd(pages: Page[]): Promise<void> {
  await expect
    .poll(
      async () => {
        const over = await Promise.all(
          pages.map(async (p) => {
            if ((await p.locator(".g-over").count()) > 0) return true;
            await act(p);
            return false;
          }),
        );
        return over.every(Boolean);
      },
      { timeout: 100_000, intervals: [60] },
    )
    .toBe(true);
}

export async function create(
  page: Page,
  o: { name: string; room: string; players: number; cpus: number },
): Promise<void> {
  await page.goto("/");
  await page.getByRole("button", { name: "Create game" }).click();
  await page.getByLabel("Room name").fill(o.room);
  await page.getByLabel("Your name").fill(o.name);
  await page.getByLabel("Password", { exact: true }).fill("tiger22");
  await page.locator(`input[name=maxPlayers][value="${o.players}"]`).check({ force: true });
  await page.locator(`input[name=cpuCount][value="${o.cpus}"]`).check({ force: true });
  await page.locator("form button[type=submit]").click();
}

/** Nothing sticks out sideways. */
export async function expectNoSidewaysScroll(page: Page): Promise<void> {
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth - innerWidth),
  ).toBeLessThanOrEqual(0);
}
