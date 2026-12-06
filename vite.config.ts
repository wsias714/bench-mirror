import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { VitePWA } from "vite-plugin-pwa";
import { fileURLToPath } from "node:url";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

// GitHub Pages serves a project site from /<repo>/. The workflow sets DEPLOY_TARGET.
const base = process.env.DEPLOY_TARGET === "gh-pages" ? "/bench-mirror/" : "/";

export default defineConfig({
  base,
  define: { __BUILD__: JSON.stringify(new Date().toISOString().slice(5, 16).replace("T", " ")) },
  // Two pages from one build: Bench Mirror at the site root and the Money app at /money/ (its own manifest and icon,
  // so it installs as a separate app). One service worker serves both and precaches both.
  build: { rollupOptions: { input: { main: fileURLToPath(new URL("index.html", import.meta.url)), money: fileURLToPath(new URL("money/index.html", import.meta.url)) } } },
  plugins: [
    react(),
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
      // Navigations to the Money page are served from its own precached page, never rewritten to Bench Mirror's index.html.
      workbox: { globPatterns: ["**/*.{js,css,html,png,svg}"], navigateFallbackDenylist: [new RegExp(`^${base}money/`)] },
    }),
    {
      // The PWA plugin adds Bench Mirror's manifest link to every page; the Money page keeps only its own, so it
      // installs as "Money" with its own icon and scope. Runs as the files are written, before the service worker is built.
      name: "money-own-manifest",
      apply: "build",
      writeBundle(opts: { dir?: string }) {
        const file = join(opts.dir ?? "dist", "money", "index.html");
        if (!existsSync(file)) return;
        writeFileSync(file, readFileSync(file, "utf8").replace(`<link rel="manifest" href="${base}manifest.webmanifest">`, ""));
      },
    },
  ],
});
