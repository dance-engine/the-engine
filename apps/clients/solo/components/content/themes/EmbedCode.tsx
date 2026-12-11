"use client";

import { useEffect, useRef } from "react";

/**
 * Embed code pasted into an embed section (e.g. Fillout's "Standard" embed: a div plus a script), added to the page
 * in the browser. Scripts set with innerHTML don't run, so each one is swapped for a fresh copy, in order, which does.
 * The code runs on the org's own site as if written there, as an embed block does in other site builders: only
 * people who can edit the org's site can add it. minHeight keeps room for it while it loads, so the page doesn't jump.
 */
export default function EmbedCode({ code, minHeight, className = "" }: { code: string; minHeight?: number; className?: string }) {
  const container = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const element = container.current;
    if (!element) return;
    element.innerHTML = code;
    for (const original of Array.from(element.querySelectorAll("script"))) {
      const script = document.createElement("script");
      for (const { name, value } of Array.from(original.attributes)) script.setAttribute(name, value);
      script.text = original.text;
      original.replaceWith(script);
    }
    return () => {
      element.innerHTML = "";
    };
  }, [code]);

  return <div ref={container} className={className} style={minHeight ? { minHeight } : undefined} />;
}
