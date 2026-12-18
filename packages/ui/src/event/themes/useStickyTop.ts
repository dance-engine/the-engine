import { useEffect, useState } from "react";

const STICKY_GAP = 24;

/**
 * The `top` for a sticky column: 24px from the top of the window if it fits, otherwise far enough up that
 * its bottom sits 24px above the window's bottom. So a column taller than the window scrolls with the page
 * until its end (e.g. the order total) is in view, and only then stays put.
 */
export function useStickyTop(ref: React.RefObject<HTMLElement | null>) {
  const [top, setTop] = useState(STICKY_GAP);
  useEffect(() => {
    const element = ref.current;
    if (!element) return;
    const update = () =>
      setTop(
        Math.min(
          STICKY_GAP,
          window.innerHeight - element.offsetHeight - STICKY_GAP,
        ),
      );
    update();
    const observer = new ResizeObserver(update);
    observer.observe(element);
    window.addEventListener("resize", update);
    return () => {
      observer.disconnect();
      window.removeEventListener("resize", update);
    };
  }, [ref]);
  return top;
}
