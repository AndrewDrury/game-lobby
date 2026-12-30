import preact from "@preact/preset-vite";
import { defineConfig } from "vite";
import { readyGames } from "../../scripts/games.mjs";

export default defineConfig({
  base: process.env.VITE_BASE ?? "/",
  appType: "mpa", // unknown paths are 404s; /<game>/ serves that game's own index.html
  plugins: [preact()],
  build: { emptyOutDir: true },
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
  preview: { port: 4173, strictPort: true },
});
