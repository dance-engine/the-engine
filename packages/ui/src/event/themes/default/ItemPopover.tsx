"use client";

import { useId, useState } from "react";
/**
 * A popover under an element, held against the window so a grid's sideways scrolling can't clip it.
 * Hidden again on scroll, as it would drift from the element.
 */
export function useItemPopover() {
  const id = useId();
  const [popover, setPopover] = useState<{ left: number; top: number; width: number; dark: boolean } | null>(null);
  const show = (target: HTMLElement) => {
    const rect = target.getBoundingClientRect();
    const width = Math.max(rect.width, 240);
    setPopover({
      left: Math.max(8, Math.min(rect.left, window.innerWidth - width - 8)),
      top: rect.bottom + 6,
      width,
      dark: hasLightText(target),
    });
    window.addEventListener("scroll", () => setPopover(null), { once: true, capture: true });
  };
  const hide = () => setPopover(null);
  /** For a tap (e.g. an (i) on a phone): opens it, closed again by the next tap anywhere else. */
  const toggle = (target: HTMLElement) => {
    if (popover) {
      hide();
      return;
    }
    show(target);
    setTimeout(() => document.addEventListener("pointerdown", hide, { once: true }), 0);
  };
  return { id, popover, show, hide, toggle };
}

/** The popover's box. Plain, not themed: dark on a dark theme, white on a light one. */
export function ItemPopover({
  popover,
  title,
  status,
  description,
  hint,
  note,
}: {
  popover: { left: number; top: number; width: number; dark: boolean } | null;
  title?: string;
  status?: string;
  description?: string;
  hint?: string;
  /** A last line, set apart under a rule (e.g. that a valued item can't be bought on its own). */
  note?: string;
}) {
  if (!popover) return null;
  const muted = popover.dark ? "text-gray-400" : "text-gray-500";
  return (
    <div
      aria-hidden="true"
      className={`pointer-events-none fixed z-50 space-y-1.5 rounded-lg px-3 py-2 text-sm leading-snug shadow-lg ring-1 ${
        popover.dark ? "bg-gray-900 text-gray-100 ring-white/15" : "bg-white text-gray-900 ring-black/10"
      }`}
      style={{ left: popover.left, top: popover.top, width: popover.width }}
    >
      {title ? (
        <p className="flex items-start justify-between gap-3">
          <span className="font-semibold">{title}</span>
          {status ? <span className={`shrink-0 text-xs font-semibold ${muted}`}>{status}</span> : null}
        </p>
      ) : null}
      {description ? <p>{description}</p> : null}
      {hint ? <p className={`text-xs ${muted}`}>{hint}</p> : null}
      {note ? (
        <p className={`border-t pt-1.5 text-xs font-semibold ${popover.dark ? "border-white/15" : "border-black/10"}`}>
          {note}
        </p>
      ) : null}
    </div>
  );
}

/** Whether an element's text is light, i.e. it sits on a dark theme. Reads the colour the browser worked out. */
function hasLightText(element: HTMLElement): boolean {
  const channels = (getComputedStyle(element).color.match(/[\d.]+/g) ?? []).slice(0, 3).map(Number);
  if (channels.length < 3) return false;
  // rgb() gives 0–255; color(srgb …) gives 0–1.
  const [r, g, b] = channels.some((c) => c > 1) ? channels.map((c) => c / 255) : channels;
  return 0.2126 * r! + 0.7152 * g! + 0.0722 * b! > 0.5;
}
