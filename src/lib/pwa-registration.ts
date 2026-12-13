/// <reference types="vite-plugin-pwa/client" />

// Only the published app may own an offline worker; previews must use live files.
export async function registerAppWorker() {
  if (!("serviceWorker" in navigator)) return;

  const hostname = window.location.hostname.toLowerCase();
  const previewLabel = /^(?:id-preview|preview)(?:-[a-z0-9]+)?--.+$/;
  const lovableHost = [".lovable.app", ".gpt-eng.com", ".gptengineer.run"].some((suffix) => hostname.endsWith(suffix));
  const preview = (lovableHost && (previewLabel.test(hostname.split(".")[0] ?? "") || /^project--.+-dev\./.test(hostname)))
    || ["lovableproject.com", "lovableproject-dev.com", "beta.lovable.dev"].some((domain) => hostname === domain || hostname.endsWith(`.${domain}`));
  const refused = !import.meta.env.PROD || window.self !== window.top || preview || new URLSearchParams(window.location.search).get("sw") === "off";

  try {
    // The old worker cached every GET, including private responses. Never retain it.
    await caches.delete("cergema-shell-v1");
    if (refused) {
      const registrations = await navigator.serviceWorker.getRegistrations();
      await Promise.allSettled(registrations.filter((registration) => {
        const worker = registration.active ?? registration.waiting ?? registration.installing;
        return worker && new URL(worker.scriptURL).origin === window.location.origin && new URL(worker.scriptURL).pathname === "/sw.js";
      }).map(async (registration) => {
        await registration.unregister();
        const names = await caches.keys();
        await Promise.allSettled(names.filter((name) => name === "cergema-static-assets-v1" || (name.startsWith("workbox-") && name.endsWith(registration.scope))).map((name) => caches.delete(name)));
      }));
      return;
    }

    const { registerSW } = await import("virtual:pwa-register");
    registerSW({
      immediate: true,
      onRegisteredSW: async (_url, registration) => {
        // Only the public home page is eligible for HTML caching, never staff pages.
        if (!registration || window.location.pathname !== "/") return;
        try {
          const cache = await caches.open(`workbox-runtime-${registration.scope}`);
          if (!(await cache.match("/"))) await cache.add("/");
        } catch {
          // Offline/cache restrictions must not interrupt normal page use.
        }
      },
    });
  } catch {
    // The app remains usable when browser policy prevents worker registration.
  }
}