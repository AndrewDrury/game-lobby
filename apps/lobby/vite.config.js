import preact from "@preact/preset-vite";
import { defineConfig } from "vite";
import { readyGames } from "../../scripts/games.mjs";

export default defineConfig({
  base: process.env.VITE_BASE ?? "/",
  appType: "mpa", // unknown paths are 404s; /<game>/ serves that game's own index.html
  plugins: [preact()],
  build: { emptyOutDir: true },
  // Bundled up front, with the same version as the rest of Preact, not when a page first asks.
  optimizeDeps: { include: ["preact/hooks"] },
  server: {
    port: 5173,
    strictPort: true,
    proxy: Object.fromEntries(
      readyGames.map((g) => [
        `/${g.id}/`,
        { target: `http://localhost:${g.dev.port}`, ws: true, changeOrigin: true },
      ]),
    ),
  },
  // Serve the built games from dist/, not through the dev proxy that preview would inherit.
  preview: { port: 4173, strictPort: true, proxy: {} },
});
