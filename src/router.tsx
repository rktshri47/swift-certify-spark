import { QueryClient } from "@tanstack/react-query";
import { createRouter } from "@tanstack/react-router";
import { routeTree } from "./routeTree.gen";

// After a new publish, old tabs may request page files that no longer exist.
// Reload once to fetch the latest version instead of showing a blank screen.
if (typeof window !== "undefined" && !(window as any).__cgmPreloadGuard) {
  (window as any).__cgmPreloadGuard = true;
  const reloadOnce = () => {
    const key = "cgm-chunk-reload";
    const last = Number(sessionStorage.getItem(key) || 0);
    if (Date.now() - last > 10000) {
      sessionStorage.setItem(key, String(Date.now()));
      window.location.reload();
    }
  };
  window.addEventListener("vite:preloadError", (e) => {
    e.preventDefault();
    reloadOnce();
  });
  window.addEventListener("unhandledrejection", (e) => {
    const msg = String((e.reason as Error)?.message ?? e.reason ?? "");
    if (/Failed to fetch dynamically imported module|Importing a module script failed/i.test(msg)) {
      reloadOnce();
    }
  });
}

export const getRouter = () => {
  // Screens reuse what they loaded for a short while instead of fetching again on every tab change.
  const queryClient = new QueryClient({ defaultOptions: { queries: { staleTime: 30_000, gcTime: 30 * 60_000 } } });

  const router = createRouter({
    routeTree,
    context: { queryClient },
    scrollRestoration: true,
    defaultPreload: "intent",
    defaultPreloadDelay: 50,
    defaultPreloadStaleTime: 0,
  });

  return router;
};
