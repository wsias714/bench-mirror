import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { VitePWA } from "vite-plugin-pwa";
import { fileURLToPath } from "node:url";
import { copyFileSync, mkdirSync } from "node:fs";
import { join } from "node:path";

// GitHub Pages serves a project site from /<repo>/. The workflow sets DEPLOY_TARGET.
const base = process.env.DEPLOY_TARGET === "gh-pages" ? "/bench-mirror/" : "/";

export default defineConfig({
  base,
  define: { __BUILD__: JSON.stringify(new Date().toISOString().slice(5, 16).replace("T", " ")) },
  // One app entry. money/index.html is a static redirect (not a Rollup input) so Vite does not inject the app shell.
  // It is copied into dist/money/ before the service worker is built, and navigations under /money/ are denied
  // the app's navigate fallback so an old home-screen icon still opens the redirect.
  build: { rollupOptions: { input: { main: fileURLToPath(new URL("index.html", import.meta.url)) } } },
  plugins: [
    react(),
    {
      name: "publish-money-redirect",
      apply: "build",
      writeBundle(opts: { dir?: string }) {
        const dir = join(opts.dir ?? "dist", "money");
        mkdirSync(dir, { recursive: true });
        copyFileSync(fileURLToPath(new URL("money/index.html", import.meta.url)), join(dir, "index.html"));
      },
    },
    VitePWA({
      registerType: "autoUpdate",
      includeAssets: ["icons/apple-touch-icon.png"],
      manifest: {
        name: "Bench Mirror",
        short_name: "Bench",
        description: "Read-only phone view of Bench: Today, Deck, this week, TWM and threads.",
        theme_color: "#2D4A6B",
        background_color: "#f4f3ef",
        display: "standalone",
        orientation: "portrait",
        start_url: base,
        scope: base,
        icons: [
          { src: `${base}icons/icon-192.png`, sizes: "192x192", type: "image/png", purpose: "any" },
          { src: `${base}icons/icon-512.png`, sizes: "512x512", type: "image/png", purpose: "any" },
          { src: `${base}icons/icon-maskable-512.png`, sizes: "512x512", type: "image/png", purpose: "maskable" },
        ],
      },
      // The snapshot is fetched from Dropbox at runtime; only the app shell is precached.
      // /money/ is the static redirect. Never rewrite that navigation to this app's index.html.
      workbox: {
        globPatterns: ["**/*.{js,css,html,png,svg}"],
        globIgnores: ["money/**"],
        navigateFallbackDenylist: [new RegExp(`^${base}money/`)],
      },
    }),
  ],
});
