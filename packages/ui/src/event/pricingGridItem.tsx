"use client";

import { useId, useState } from "react";
import type { ItemType } from "@dance-engine/schemas/bundle";
import { formatPounds, getPriceInCents, isSoldOnItsOwn, type PriceTier } from "./lib/eventPricing";

/** What a pricing grid (PricingCardGrid or PricingDotGrid) needs to draw and pick its items. */
export type CellState = {
  selectedItemIds: Set<string>;
  includedItemIds: Set<string>;
  /** Items in the pass being looked at (hovered or focused), outlined so people can see what it covers. */
  previewItemIds: Set<string>;
  /** The cheapest pass price (pennies) for each item that's in a pass. */
  cheapestPassFor: Map<string, number>;
  pricingTier: PriceTier;
  /** Picks or unpicks an item; the cheapest passes and tickets for everything picked are then chosen. */
  onToggleItem: (item: ItemType) => void;
  /** Items the customer asked for: picked, or in a pass they ticked. */
  requestedItemIds: Set<string>;
};

/**
 * Where an item stands. Requested: asked for (picked, or in a pass they ticked); clicking unticks it.
 * Included: only here because a chosen pass has it; clicking asks for it, which costs nothing more.
 */
export function itemCellState(
  item: ItemType,
  state: CellState,
  {
    showValue = false,
  }: {
    /**
     * Label a priced item that's only sold in a pass with what it's worth ("£45 value") rather than its
     * cheapest pass. PricingCardGrid does, as it's only used when some items in the table are sold on their
     * own, so the value sits beside real prices; PricingDotGrid (everything in a pass) doesn't.
     */
    showValue?: boolean;
  } = {},
) {
  const isRequested = state.requestedItemIds.has(item.ksuid) || state.selectedItemIds.has(item.ksuid);
  const isIncluded = !isRequested && state.includedItemIds.has(item.ksuid);
  const isPreviewed = state.previewItemIds.has(item.ksuid);
  const soldOut = item.status !== "live";
  const passOnly = !isSoldOnItsOwn(item);
  const passPrice = state.cheapestPassFor.get(item.ksuid);
  // Not sold on its own, but given a price (e.g. a party only in passes, priced to show what it's worth).
  const value = passOnly && item.not_purchaseable ? getPriceInCents(item, state.pricingTier) : 0;
  const showsValue = showValue && value > 0;
  // Anything requested or included can be clicked; otherwise only what's on sale, alone or in a pass.
  const canToggle = isRequested || isIncluded || (!soldOut && (!passOnly || passPrice !== undefined));

  const status = isRequested
    ? "✓ Selected"
    : isIncluded
      ? "Comes with your pass"
      : soldOut
        ? "Sold out"
        : passOnly
          ? passPrice !== undefined
            ? showsValue
              ? `${formatPounds(value)} value`
              : `Pass from ${formatPounds(passPrice)}`
            : "Not on sale"
          : formatPounds(getPriceInCents(item, state.pricingTier));

  // What clicking does, shown under the description.
  const hint = isRequested
    ? "Untick to leave it out; the best option for the rest is chosen."
    : isIncluded
      ? "Your pass already has this. Tick it to keep it if you change passes."
      : passOnly && canToggle
        ? showsValue
          ? "Picking it adds the cheapest pass that has it."
          : "Only sold in a pass: picking it adds the cheapest pass that has it."
        : undefined;
  // At the foot of the hover info whenever the item is labelled with its value, so a price isn't taken
  // for something you can buy.
  const note = showsValue ? "Can't be bought on its own: it comes in a pass." : undefined;

  return { isRequested, isIncluded, isPreviewed, soldOut, passOnly, canToggle, status, hint, note };
}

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
