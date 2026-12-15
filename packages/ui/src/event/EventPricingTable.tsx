"use client";

import { useId, useState } from "react";
import type { ItemType } from "@dance-engine/schemas/bundle";
import { arrangeItems, cellId, type PricingTable } from "../pricingTable/pricingTable";
import { formatPounds, getPriceInCents, isSoldOnItsOwn, type PriceTier } from "./lib/eventPricing";

type CellState = {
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
 * The event's items laid out in its pricing table: e.g. days across the top and classes, workshops and
 * parties down the side. Any item can be picked from its cell: items that only come in a pass show
 * the cheapest pass that has them, and picking one chooses the cheapest pass (or passes) for everything
 * picked. Items covered by a chosen pass are ticked, so a pass's row or column lights up.
 * On phones the table becomes one block per column (e.g. per day).
 * Items on sale that aren't in the table (or whose column or row has gone) are listed underneath it.
 */
export default function EventPricingTable({
  table,
  items,
  ...cellState
}: CellState & {
  table: PricingTable;
  items: ItemType[];
}) {
  const columns = table.columns ?? [];
  const rows = table.rows ?? [];
  const { cells, unplaced, misplaced } = arrangeItems(table, items);
  const extras = [...unplaced, ...misplaced];
  const cellItems = (column: string, row: string) => cells.get(cellId(column, row)) ?? [];

  const headingClass = "text-xs font-black uppercase tracking-[0.18em]";

  return (
    <>
      {/* Wide screens: a grid of cards, column headings across the top and row headings down the side. */}
      <div className="hidden overflow-x-auto pb-2 md:block">
        <div
          role="table"
          aria-label={`${table.row_title || "Rows"} by ${table.column_title || "columns"}`}
          className="grid gap-3"
          style={{ gridTemplateColumns: `minmax(7rem, max-content) repeat(${columns.length}, minmax(11rem, 1fr))` }}
        >
          <div role="row" className="contents">
            <div role="columnheader" />
            {columns.map((column) => (
              <div
                key={column.key}
                role="columnheader"
                className={`${headingClass} border-b-2 px-1 pb-2`}
                style={{ color: "var(--area-page-text)", borderColor: "var(--brand-primary)" }}
              >
                {column.title}
              </div>
            ))}
          </div>
          {rows.map((row) => (
            <div key={row.key} role="row" className="contents">
              <div
                role="rowheader"
                className={`${headingClass} flex items-start pr-2 pt-3`}
                style={{ color: "var(--area-page-text)" }}
              >
                {row.title}
              </div>
              {columns.map((column) => (
                <div key={column.key} role="cell" className="min-w-0">
                  <CellItems items={cellItems(column.key, row.key)} {...cellState} />
                </div>
              ))}
            </div>
          ))}
        </div>
      </div>

      {/* Phones: one block per column, its rows' cards inside. */}
      <div className="space-y-8 md:hidden">
        {columns.map((column) => {
          const filledRows = rows.filter((row) => cellItems(column.key, row.key).length > 0);
          if (!filledRows.length) return null;
          return (
            <section key={column.key}>
              <h4
                className={`${headingClass} border-b-2 pb-2`}
                style={{ color: "var(--area-page-text)", borderColor: "var(--brand-primary)" }}
              >
                {column.title}
              </h4>
              <div className="mt-3 space-y-4">
                {filledRows.map((row) => (
                  <div key={row.key}>
                    <p className="text-[11px] font-semibold uppercase tracking-[0.22em]" style={{ color: "var(--area-page-muted)" }}>
                      {row.title}
                    </p>
                    <div className="mt-1.5">
                      <CellItems items={cellItems(column.key, row.key)} columns {...cellState} />
                    </div>
                  </div>
                ))}
              </div>
            </section>
          );
        })}
      </div>

      {extras.length > 0 ? (
        <section className="mt-10">
          <h4
            className={`${headingClass} border-b-2 pb-2`}
            style={{ color: "var(--area-page-text)", borderColor: "var(--brand-primary)" }}
          >
            Also available
          </h4>
          <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {extras.map((item) => (
              <CellItem key={item.ksuid} item={item} {...cellState} />
            ))}
          </div>
        </section>
      ) : null}
    </>
  );
}

/** A cell's cards, stacked; on phones (`columns`) two to a row. An empty cell is a faint dashed slot. */
function CellItems({ items, columns = false, ...state }: CellState & { items: ItemType[]; columns?: boolean }) {
  if (!items.length) {
    return (
      <div
        className="h-full min-h-[2.5rem] rounded-lg border border-dashed"
        style={{ borderColor: "var(--area-card-border)" }}
        aria-label="Nothing here"
      />
    );
  }
  return (
    <ul className={columns ? "grid gap-2 sm:grid-cols-2" : "space-y-2"}>
      {items.map((item) => (
        <li key={item.ksuid}>
          <CellItem item={item} {...state} />
        </li>
      ))}
    </ul>
  );
}

function CellItem({
  item,
  selectedItemIds,
  includedItemIds,
  previewItemIds,
  cheapestPassFor,
  pricingTier,
  onToggleItem,
  requestedItemIds,
}: CellState & { item: ItemType }) {
  // Requested: asked for (picked, or in a pass they ticked); clicking unticks it. Included: only here
  // because a chosen pass has it; clicking asks for it, which costs nothing more.
  const isRequested = requestedItemIds.has(item.ksuid) || selectedItemIds.has(item.ksuid);
  const isIncluded = !isRequested && includedItemIds.has(item.ksuid);
  const isPreviewed = previewItemIds.has(item.ksuid);
  const soldOut = item.status !== "live";
  const passOnly = !isSoldOnItsOwn(item);
  const passPrice = cheapestPassFor.get(item.ksuid);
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
            ? `Pass from ${formatPounds(passPrice)}`
            : "Not on sale"
          : formatPounds(getPriceInCents(item, pricingTier));

  const description = item.description?.trim();
  // What clicking does, shown under the description.
  const hint = isRequested
    ? "Untick to leave it out; the best option for the rest is chosen."
    : isIncluded
      ? "Your pass already has this. Tick it to keep it if you change passes."
      : passOnly && canToggle
        ? "Only sold in a pass: picking it adds the cheapest pass that has it."
        : undefined;
  const descriptionId = useId();
  // Where the description popover goes: under the card, held against the window so the grid's
  // sideways scrolling can't clip it. Hidden again on scroll, as it would drift from the card.
  const [popover, setPopover] = useState<{ left: number; top: number; width: number; dark: boolean } | null>(null);
  const showDescription = (target: HTMLElement) => {
    if (!description && !hint) return;
    const rect = target.getBoundingClientRect();
    const width = Math.max(rect.width, 240);
    setPopover({
      left: Math.min(rect.left, window.innerWidth - width - 8),
      top: rect.bottom + 6,
      width,
      dark: hasLightText(target),
    });
    window.addEventListener("scroll", () => setPopover(null), { once: true, capture: true });
  };
  // The (i): opens the description without picking the item (on phones it's the only way to see it).
  const toggleInfo = (e: React.SyntheticEvent<HTMLElement>) => {
    e.preventDefault();
    e.stopPropagation();
    if (popover) {
      setPopover(null);
      return;
    }
    const card = e.currentTarget.closest("button");
    if (!card) return;
    showDescription(card);
    // Closed by the next tap anywhere else.
    setTimeout(() => document.addEventListener("pointerdown", () => setPopover(null), { once: true }), 0);
  };

  return (
    <>
    <button
      type="button"
      onMouseEnter={(e) => showDescription(e.currentTarget)}
      onMouseLeave={() => setPopover(null)}
      onFocus={(e) => showDescription(e.currentTarget)}
      onBlur={() => setPopover(null)}
      aria-describedby={description || hint ? descriptionId : undefined}
      onClick={() => canToggle && onToggleItem(item)}
      disabled={!canToggle}
      aria-pressed={canToggle ? isRequested : undefined}
      className={`flex w-full items-start justify-between gap-3 rounded-lg px-3 py-2 text-left text-sm shadow-sm transition ${
        canToggle ? "cursor-pointer hover:-translate-y-0.5" : "cursor-default"
      } ${soldOut && !isRequested && !isIncluded ? "opacity-60" : ""}`}
      style={{
        color: "var(--area-card-text)",
        // Requested: solid and tinted. Included: a lighter tint and a thin outline.
        backgroundColor: isRequested
          ? "color-mix(in srgb, var(--brand-primary) 14%, var(--area-card))"
          : isIncluded
            ? "color-mix(in srgb, var(--brand-primary) 6%, var(--area-card))"
            : "var(--area-card)",
        outline: isRequested
          ? "2px solid var(--brand-primary)"
          : isPreviewed
            ? "2px dashed var(--brand-primary)"
            : isIncluded
              ? "1px solid var(--brand-primary)"
              : "1px solid var(--area-card-border)",
        outlineOffset: "-1px",
      }}
    >
      <span className="flex min-w-0 items-start gap-1.5">
        <span className="font-semibold leading-snug">{item.name}</span>
        {description ? (
          // The card is a button, so the (i) can't be one: a focusable span that works from the keyboard.
          <span
            role="button"
            tabIndex={0}
            aria-label={`About ${item.name}`}
            aria-expanded={Boolean(popover)}
            onClick={toggleInfo}
            onPointerDown={(e) => e.stopPropagation()}
            onKeyDown={(e) => {
              if (e.key === "Enter" || e.key === " ") toggleInfo(e);
            }}
            className="mt-0.5 inline-flex size-4 shrink-0 cursor-pointer items-center justify-center rounded-full text-[10px] font-bold italic leading-none opacity-60 hover:opacity-100"
            style={{ outline: "1px solid currentColor", outlineOffset: "-1px" }}
          >
            i
          </span>
        ) : null}
      </span>
      <span
        className={`shrink-0 rounded-md px-2 py-0.5 text-xs whitespace-nowrap ${isRequested ? "font-black" : "font-semibold"}`}
        style={
          isRequested
            ? { backgroundColor: "var(--brand-primary)", color: "var(--brand-primary-text)" }
            : isIncluded
              ? { color: "var(--brand-accent-on-card)", outline: "1px solid var(--brand-primary)", outlineOffset: "-1px" }
              : {
                  color: passOnly || soldOut ? "var(--area-card-muted)" : "var(--area-card-text)",
                  outline: "1px solid var(--area-card-border)",
                  outlineOffset: "-1px",
                }
        }
      >
        {status}
      </span>
    </button>
    {description || hint ? (
      <span id={descriptionId} className="sr-only">
        {[description, hint].filter(Boolean).join(" ")}
      </span>
    ) : null}
    {popover ? (
      <div
        aria-hidden="true"
        // Plain, not themed: dark on a dark theme, white on a light one.
        className={`pointer-events-none fixed z-50 rounded-lg px-3 py-2 text-sm leading-snug shadow-lg ring-1 ${
          popover.dark ? "bg-gray-900 text-gray-100 ring-white/15" : "bg-white text-gray-900 ring-black/10"
        }`}
        style={{ left: popover.left, top: popover.top, width: popover.width }}
      >
        {description ? <p>{description}</p> : null}
        {hint ? (
          <p className={`text-xs ${description ? "mt-1.5" : ""} ${popover.dark ? "text-gray-400" : "text-gray-500"}`}>
            {hint}
          </p>
        ) : null}
      </div>
    ) : null}
    </>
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
