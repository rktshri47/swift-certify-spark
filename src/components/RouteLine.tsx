import { useRouterState } from "@tanstack/react-router";

/** Shows that a click was heard while the next page is still loading. */
export function RouteLine() {
  const to = useRouterState({ select: (s) => s.isLoading && s.resolvedLocation && s.location.pathname !== s.resolvedLocation.pathname ? s.location.pathname : null });
  if (!to) return null;
  return <div key={to} role="progressbar" aria-label="Loading page" className="route-line pointer-events-none fixed inset-x-0 top-0 z-[90] h-0.5 bg-ember"/>;
}
