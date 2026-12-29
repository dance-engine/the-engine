"use client";

import { useEffect, useState } from "react";

/**
 * On phones, a tab at the right edge of the screen that stays put as the page scrolls and jumps to the cart. Its
 * text runs up the side so it fits in the page's margin, with an arrow under it pointing to where the cart is.
 * Gone while the cart is on screen, so it can't cover it.
 */
export default function JumpToCartTab() {
  const [cart, setCart] = useState<"below" | "in view" | "above">("below");
  useEffect(() => {
    const section = document.getElementById("checkout");
    if (!section || typeof IntersectionObserver === "undefined") return;
    const observer = new IntersectionObserver((entries) => {
      const entry = entries.at(-1);
      if (entry) setCart(entry.isIntersecting ? "in view" : entry.boundingClientRect.top < 0 ? "above" : "below");
    });
    observer.observe(section);
    return () => observer.disconnect();
  }, []);

  if (cart === "in view") return null;
  return (
    <a
      href="#checkout"
      className="fixed right-0 top-1/2 z-20 flex w-9 -translate-y-1/2 flex-col items-center gap-2 rounded-l-lg py-4 text-sm font-semibold shadow-lg md:hidden"
      style={{ backgroundColor: "var(--brand-primary)", color: "var(--brand-primary-text)" }}
    >
      <span className="rotate-180 whitespace-nowrap [writing-mode:vertical-rl]">Jump to cart</span>
      <span aria-hidden="true">{cart === "above" ? "↑" : "↓"}</span>
    </a>
  );
}
