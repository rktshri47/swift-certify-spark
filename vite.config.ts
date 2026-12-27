// @lovable.dev/vite-tanstack-config already includes the following — do NOT add them manually
// or the app will break with duplicate plugins:
//   - TanStack devtools (dev-only, first), tanstackStart, viteReact, tailwindcss, tsConfigPaths,
//     nitro (build-only using cloudflare as a default target), VITE_* env injection, @ path alias,
//     React/TanStack dedupe, error logger plugins, and sandbox detection (port/host/strictPort).
// You can pass additional config via defineConfig({ vite: { ... }, etc... }) if needed.
import { defineConfig } from "@lovable.dev/vite-tanstack-config";
import { VitePWA } from "vite-plugin-pwa";
import { loadEnv } from "vite";
import { fileURLToPath } from "node:url";

// Server-only environment; never copy these values into client define entries.
Object.assign(process.env, loadEnv(process.env["NODE_ENV"] ?? "development", process.cwd(), ""));
const entitiesPath = fileURLToPath(new URL("./node_modules/entities/", import.meta.url));

export default defineConfig({
  vite: {
    resolve: {
      alias: [
        { find: "entities/lib/decode.js", replacement: `${entitiesPath}lib/decode.js` },
        { find: "entities/lib/encode.js", replacement: `${entitiesPath}lib/encode.js` },
        { find: /^entities$/, replacement: fileURLToPath(new URL("./node_modules/entities", import.meta.url)) },
      ],
    },
    plugins: [VitePWA({
      strategies: "generateSW",
      filename: "sw.js",
      outDir: "dist/client",
      registerType: "autoUpdate",
      injectRegister: null,
      manifest: false,
      devOptions: { enabled: false },
      workbox: {
        navigateFallback: null,
        cleanupOutdatedCaches: true,
        globPatterns: ["assets/**/*.{js,css,woff,woff2,png,jpg,jpeg,webp,svg,ico}"],
        runtimeCaching: [
          {
            // Cache only versioned, same-origin build files, never API responses.
            urlPattern: ({ url, sameOrigin }) => sameOrigin && /^\/assets\/.+-[A-Za-z0-9_-]{8,}\.(?:js|css|woff2?|png|jpe?g|webp|svg|ico)$/.test(url.pathname),
            handler: "CacheFirst",
            options: {
              cacheName: "cergema-static-assets-v1",
              expiration: { maxEntries: 200, maxAgeSeconds: 30 * 24 * 60 * 60 },
              cacheableResponse: { statuses: [200] },
            },
          },
          {
            // Keep HTML fresh and restrict offline HTML to the public home page.
            urlPattern: ({ request, url, sameOrigin }) => sameOrigin && request.mode === "navigate" && url.pathname === "/" && !url.search,
            handler: "NetworkFirst",
            options: { cacheableResponse: { statuses: [200] } },
          },
        ],
      },
    })],
  },
  tanstackStart: {
    // Redirect TanStack Start's bundled server entry to src/server.ts (our SSR error wrapper).
    // nitro/vite builds from this
    server: { entry: "server" },
  },
});
