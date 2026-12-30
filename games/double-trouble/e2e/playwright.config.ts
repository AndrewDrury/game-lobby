import { defineConfig, devices } from "@playwright/test";

const ROOT = new URL("..", import.meta.url).pathname;
// Minimal typing for the Node global (no @types/node dependency).
declare const process: { env: Record<string, string | undefined> };
// Own ports, so that a run never meets the dev servers (5175/8788) or Color Dice.
const SERVER_PORT = process.env.E2E_SERVER_PORT ?? "8798";
const CLIENT_PORT = process.env.E2E_CLIENT_PORT ?? "5185";
const SERVER_URL = `http://localhost:${SERVER_PORT}`;
const CLIENT_URL = `http://localhost:${CLIENT_PORT}`;

export default defineConfig({
  testDir: ".",
  testMatch: "**/*.spec.ts",
  outputDir: "test-results",
  reporter: "list",
  fullyParallel: true,
  timeout: 120_000,
  expect: { timeout: 15_000 },
  use: {
    baseURL: CLIENT_URL,
    // The installed Chrome: no browser download needed.
    channel: "chrome",
    reducedMotion: "reduce",
    locale: "en-US",
    trace: "retain-on-failure",
  },
  webServer: [
    {
      command:
        `rm -rf .wrangler/e2e-${SERVER_PORT} && npx wrangler dev --port ${SERVER_PORT} ` +
        `--inspector-port ${Number(SERVER_PORT) + 2000} --persist-to .wrangler/e2e-${SERVER_PORT} ` +
        `--var ALLOWED_ORIGINS:${CLIENT_URL} --var ALLOW_TEST_HOOKS:1 --var TEST_PACE_MS:40 --var TEST_NO_LIMITS:1 ` +
        `--var PBKDF2_ITERATIONS:1000`,
      cwd: `${ROOT}apps/server`,
      url: `${SERVER_URL}/health`,
      timeout: 120_000,
    },
    {
      command:
        `npx vite build --outDir node_modules/.e2e-dist --emptyOutDir && ` +
        `npx vite preview --outDir node_modules/.e2e-dist --port ${CLIENT_PORT} --strictPort`,
      cwd: `${ROOT}apps/client`,
      env: {
        VITE_SERVER_URL: SERVER_URL,
        // Double Trouble stands in for the site's other game, under another name.
        VITE_OTHER_GAMES: JSON.stringify([
          {
            id: "twin",
            name: "Twin Trouble",
            url: "/",
            server: SERVER_URL,
            sessions: "doubleTrouble:sessions",
            min: 3,
            max: 8,
          },
        ]),
      },
      url: CLIENT_URL,
      timeout: 120_000,
    },
  ],
  projects: [
    { name: "desktop", use: { viewport: { width: 1280, height: 800 } } },
    {
      name: "phone",
      use: {
        ...devices["Pixel 7"],
        viewport: { width: 360, height: 640 },
        isMobile: true,
        hasTouch: true,
      },
    },
  ],
});
