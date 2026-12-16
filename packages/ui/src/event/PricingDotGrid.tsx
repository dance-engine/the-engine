"use client";

import { useRef, type CSSProperties } from "react";
import type { ItemType } from "@dance-engine/schemas/bundle";
import { arrangeItems, cellId, type PricingTable } from "../pricingTable/pricingTable";
import { ItemPopover, itemCellState, useItemPopover, type CellState } from "./pricingGridItem";

/**
 * The event's pricing table with a dot for each item instead of a card: the same rows and columns
 * as PricingCardGrid, but small enough to fit a phone without changing shape. Used when everything in
 * the table only comes in a pass, so the grid is mostly a picture of what each pass covers.
 * A dot is picked like a card (the cheapest passes for everything picked are chosen); its name, price
 * and description show on hover, focus or tap.
 * Items on sale that aren't in the table (or whose column or row has gone) are listed underneath it.
 */
export default function PricingDotGrid({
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
      {/* On phones the grid runs out to the screen's edges (the -mx-10 undoes the page's px-4 and the ticket
          section's p-6) so it has room without scrolling; it still scrolls if there are too many columns. */}
      <div className="overflow-x-auto pb-2 max-sm:-mx-10 max-sm:px-2">
        <div
          role="table"
          aria-label={`${table.row_title || "Rows"} by ${table.column_title || "columns"}`}
          // Stacked under the passes (below lg) the columns share the full width; beside them (lg up, see
          // EventTicketOptionsSection) the grid is only as wide as its fixed-width columns, so long headings wrap.
          // On the smallest screens columns can shrink to a dot's width; headings too wide to lie flat read upwards
          // at a tilt (the right padding leaves space for the last heading's lean).
          className="grid w-full items-center gap-x-2 gap-y-1 max-sm:pr-8 [--dot-column:minmax(2.5rem,1fr)] sm:[--dot-column:minmax(6.5rem,1fr)] lg:w-fit lg:[--dot-column:6.5rem]"
          style={{ gridTemplateColumns: `max-content repeat(${columns.length}, var(--dot-column))` }}
        >
          <div role="row" className="contents">
            <div role="columnheader" />
            {columns.map((column) => (
              <div
                key={column.key}
                role="columnheader"
                // Clipped below its own bottom edge (only there), so a tilted heading's block stops at the underline.
                className={`${headingClass} @container flex self-end justify-center border-b-2 px-1 pb-2 text-center [clip-path:inset(-100vh_-100vw_0_-100vw)]`}
                style={{ color: "var(--area-page-text)", borderColor: "var(--brand-primary)" }}
              >
                {/* Until the column is wide enough for the heading to lie flat (6rem inside its padding: the 6.5rem columns have
                    from sm up), it reads bottom to top, leaned 20° to the right, on a block of the underline's colour.
                    The block reaches 0.625rem below the cell (-mb-5 undoes the cell's padding and border and that much
                    again; pb-5 puts the text back 0.5rem above the line), so when the tilt pivots on its bottom both
                    lower corners stay under the line, where the clip hides them: it looks like it rises from the line. */}
                <span className="-mb-5 inline-block origin-bottom rotate-20 rounded-t-md bg-(--brand-primary) px-1.5 pb-5 pt-1.5 text-(--brand-primary-text) @min-[6rem]:m-0 @min-[6rem]:rotate-0 @min-[6rem]:rounded-none @min-[6rem]:bg-transparent @min-[6rem]:p-0 @min-[6rem]:text-inherit">
                  <span className="block max-h-28 rotate-180 text-left [writing-mode:vertical-rl] @min-[6rem]:max-h-none @min-[6rem]:rotate-0 @min-[6rem]:text-center @min-[6rem]:[writing-mode:horizontal-tb]">
                    {column.title}
                  </span>
                </span>
              </div>
            ))}
          </div>
          {rows.map((row) => (
            <div key={row.key} role="row" className="contents">
              <div
                role="rowheader"
                className={`${headingClass} pr-2`}
                style={{ color: "var(--area-page-text)" }}
              >
                {row.title}
              </div>
              {columns.map((column) => (
                <div key={column.key} role="cell" className="flex min-h-10 flex-wrap items-center justify-center gap-2 py-1">
                  {cellItems(column.key, row.key).map((item) => (
                    <ItemDot key={item.ksuid} item={item} {...cellState} />
                  ))}
                </div>
              ))}
            </div>
          ))}
        </div>
      </div>

      <DotKey />

      {extras.length > 0 ? (
        <section className="mt-10">
          <h4
            className={`${headingClass} border-b-2 pb-2`}
            style={{ color: "var(--area-page-text)", borderColor: "var(--brand-primary)" }}
          >
            Also available
          </h4>
          <ul className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {extras.map((item) => (
              <li key={item.ksuid} className="flex items-center gap-3 text-sm font-semibold" style={{ color: "var(--area-page-text)" }}>
                <ItemDot item={item} {...cellState} />
                {item.name}
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </>
  );
}

/** What the dots' looks mean. */
function DotKey() {
  const entries: [string, CSSProperties][] = [
    ["Selected", requestedStyle],
    ["Comes with your pass", includedStyle],
    ["Available", availableStyle],
  ];
  return (
    <ul className="mt-4 flex flex-wrap gap-x-5 gap-y-2 text-xs font-semibold" style={{ color: "var(--area-page-muted)" }}>
      {entries.map(([label, style]) => (
        <li key={label} className="flex items-center gap-2">
          <span aria-hidden="true" className="inline-block size-4 rounded-full" style={{ ...style, outlineOffset: "-1px" }} />
          {label}
        </li>
      ))}
      <li>Point at or tap a dot to see what it is.</li>
    </ul>
  );
}

const requestedStyle: CSSProperties = {
  backgroundColor: "var(--brand-primary)",
  color: "var(--brand-primary-text)",
  outline: "2px solid var(--brand-primary)",
};
const includedStyle: CSSProperties = {
  backgroundColor: "color-mix(in srgb, var(--brand-primary) 35%, var(--area-card))",
  outline: "2px solid var(--brand-primary)",
};
const availableStyle: CSSProperties = {
  backgroundColor: "var(--area-card)",
  outline: "2px solid var(--area-card-border)",
};

function ItemDot({ item, ...state }: CellState & { item: ItemType }) {
  const { isRequested, isIncluded, isPreviewed, soldOut, canToggle, status, hint } = itemCellState(item, state);
  const description = item.description?.trim();
  const info = useItemPopover();
  // Phones have no hover, so a tap both picks the item and shows what it is.
  const tapped = useRef(false);

  return (
    <>
      <button
        type="button"
        onPointerDown={(e) => {
          tapped.current = e.pointerType === "touch";
        }}
        onMouseEnter={(e) => info.show(e.currentTarget)}
        onMouseLeave={info.hide}
        onFocus={(e) => info.show(e.currentTarget)}
        onBlur={info.hide}
        onClick={(e) => {
          if (canToggle) state.onToggleItem(item);
          if (tapped.current) info.toggle(e.currentTarget);
        }}
        aria-disabled={!canToggle}
        aria-pressed={canToggle ? isRequested : undefined}
        aria-label={`${item.name}: ${status}`}
        aria-describedby={description || hint ? info.id : undefined}
        className={`inline-flex size-7 shrink-0 items-center justify-center rounded-full text-xs font-black transition ${
          canToggle ? "cursor-pointer hover:scale-110" : "cursor-default"
        } ${!canToggle || (soldOut && !isRequested && !isIncluded) ? "opacity-40" : ""}`}
        style={{
          ...(isRequested ? requestedStyle : isIncluded ? includedStyle : availableStyle),
          // The pass being looked at outlines the items it covers.
          ...(isPreviewed && !isRequested ? { outline: "2px dashed var(--brand-primary)" } : {}),
          outlineOffset: "-1px",
        }}
      >
        {isRequested ? <span aria-hidden="true">✓</span> : null}
      </button>
      {description || hint ? (
        <span id={info.id} className="sr-only">
          {[description, hint].filter(Boolean).join(" ")}
        </span>
      ) : null}
      <ItemPopover popover={info.popover} title={item.name} status={status} description={description} hint={hint} />
    </>
  );
}
