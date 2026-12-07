import { useEffect, useRef, useState } from "react";

/** A long heading stays at two lines on a phone; tapping it opens the full text. Wide screens always show all of it. */
export function ClampTitle({ children, className = "" }: { children: string; className?: string }) {
  const ref = useRef<HTMLHeadingElement>(null);
  const [open, setOpen] = useState(false);
  const [long, setLong] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el || open) return;
    const check = () => setLong(el.scrollHeight > el.clientHeight + 1);
    check();
    const ro = new ResizeObserver(check);
    ro.observe(el);
    return () => ro.disconnect();
  }, [open, children]);
  return <div className="min-w-0">
    <h1 ref={ref} onClick={long ? () => setOpen((o) => !o) : undefined} className={`${className} break-words ${open ? "" : "line-clamp-2 md:line-clamp-none"} ${long ? "cursor-pointer md:cursor-auto" : ""}`}>{children}</h1>
    {long && <button type="button" aria-expanded={open} onClick={() => setOpen((o) => !o)} className="mt-1 text-xs font-semibold text-primary md:hidden">{open ? "Less" : "More"}</button>}
  </div>;
}
