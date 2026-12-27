import { lazy, Suspense, type ComponentProps, type ComponentType } from "react";
import { LoaderCircle } from "@/components/icons";

/** A heavy tool whose code is fetched only when it is first shown; `warm` fetches it ahead of time. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function lazyPanel<C extends ComponentType<any>>(load: () => Promise<C>) {
  type P = ComponentProps<C>;
  let pending: Promise<{ default: ComponentType<P> }> | undefined;
  const fetchOnce = () => (pending ??= load().then((c) => ({ default: c as ComponentType<P> })).catch((e) => { pending = undefined; throw e; }));
  const Inner = lazy(fetchOnce) as unknown as ComponentType<P>;
  function Panel(props: P) {
    return (
      <Suspense fallback={<div className="flex min-h-40 items-center justify-center text-muted-foreground" role="status" aria-label="Loading"><LoaderCircle className="size-5 animate-spin" /></div>}>
        <Inner {...props} />
      </Suspense>
    );
  }
  Panel.warm = () => { void fetchOnce().catch(() => undefined); };
  return Panel;
}
