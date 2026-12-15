// Pricing table: an optional grid on an event that lays out its items, e.g. days across the top and
// types (classes, workshops, party) down the side. Items sit in it by the keys of a column and a row.
// Keys are readable slugs ('saturday', 'classes') made from the title when a column or row is created,
// and never change afterwards, so renaming a title doesn't move items and the stored data stays readable.
// Removing a column or row leaves its items' keys alone: they show as needing a new place.

export type PricingTableHeading = { key: string; title: string };

export type PricingTable = {
  enabled?: boolean;
  column_title?: string;
  row_title?: string;
  columns?: PricingTableHeading[];
  rows?: PricingTableHeading[];
};

/** Where an item sits. Blank (or missing) keys mean it isn't in the table. */
export type Placement = { column?: string | null; row?: string | null };

export type PlaceableItem = Placement & { ksuid: string };

export const PRICING_TABLE_KEY_MAX = 64;
export const DEFAULT_COLUMN_TITLE = "Day";
export const DEFAULT_ROW_TITLE = "Type";

/** A readable key from a title: "Saturday 13th" → "saturday-13th", "Workshops & Masterclasses" → "workshops-masterclasses". */
export function slugifyKey(title: string, fallback = "item"): string {
  const slug = title
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "") // accents: "Soirée" → "soiree"
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, PRICING_TABLE_KEY_MAX)
    .replace(/-+$/g, "");
  return slug || fallback;
}

/** A key for a new column or row that no other column (or row) uses: "classes", then "classes-2", "classes-3"… */
export function uniqueKey(title: string, taken: Iterable<string>, fallback = "item"): string {
  const used = new Set(taken);
  const base = slugifyKey(title, fallback);
  if (!used.has(base)) return base;
  for (let n = 2; ; n += 1) {
    const suffix = `-${n}`;
    const candidate = `${base.slice(0, PRICING_TABLE_KEY_MAX - suffix.length).replace(/-+$/g, "")}${suffix}`;
    if (!used.has(candidate)) return candidate;
  }
}

/** Whether the event page should show the grid rather than its usual list of items. */
export function isPricingTableShown(table: PricingTable | null | undefined): table is PricingTable {
  return Boolean(table && table.enabled !== false && table.columns?.length && table.rows?.length);
}

const MAX_DEFAULT_DAYS = 7;

/**
 * A starting table for an event that doesn't have one: days across the top when the event runs over
 * several days (one column per day, named for the weekday), nothing down the side yet.
 */
export function defaultPricingTable(startsAt?: string, endsAt?: string): PricingTable {
  const columns: PricingTableHeading[] = [];
  const start = startsAt ? new Date(startsAt) : null;
  const end = endsAt ? new Date(endsAt) : null;
  if (start && end && !Number.isNaN(start.getTime()) && !Number.isNaN(end.getTime())) {
    const day = new Date(start.getFullYear(), start.getMonth(), start.getDate());
    const lastDay = new Date(end.getFullYear(), end.getMonth(), end.getDate());
    const days: Date[] = [];
    while (day <= lastDay && days.length <= MAX_DEFAULT_DAYS) {
      days.push(new Date(day));
      day.setDate(day.getDate() + 1);
    }
    // A one-day event has no days to choose between; a very long one is better set up by hand.
    if (days.length > 1 && days.length <= MAX_DEFAULT_DAYS) {
      days.forEach((date) => {
        const title = date.toLocaleDateString("en-GB", { weekday: "long" });
        columns.push({ key: uniqueKey(title, columns.map((c) => c.key), "day"), title });
      });
    }
  }
  return { enabled: true, column_title: DEFAULT_COLUMN_TITLE, row_title: DEFAULT_ROW_TITLE, columns, rows: [] };
}

const blankToNull = (value: string | null | undefined) => (value && value.trim() ? value.trim() : null);

/** The map key for one cell of the grid. */
export const cellId = (column: string, row: string) => `${column}\u0000${row}`;

export type ArrangedItems<T> = {
  /** Items in each cell, by cellId(column, row), in the order given. */
  cells: Map<string, T[]>;
  /** Items that aren't in the table. */
  unplaced: T[];
  /** Items whose column or row isn't in the table (removed, or only half placed): they need a new place. */
  misplaced: T[];
};

/** Sorts items into the table's cells, the items left out of it and those that point at a column or row it no longer has. */
export function arrangeItems<T extends PlaceableItem>(table: PricingTable, items: T[]): ArrangedItems<T> {
  const columnKeys = new Set((table.columns ?? []).map((c) => c.key));
  const rowKeys = new Set((table.rows ?? []).map((r) => r.key));
  const arranged: ArrangedItems<T> = { cells: new Map(), unplaced: [], misplaced: [] };
  items.forEach((item) => {
    const column = blankToNull(item.column);
    const row = blankToNull(item.row);
    if (!column && !row) {
      arranged.unplaced.push(item);
    } else if (column && row && columnKeys.has(column) && rowKeys.has(row)) {
      const id = cellId(column, row);
      arranged.cells.set(id, [...(arranged.cells.get(id) ?? []), item]);
    } else {
      arranged.misplaced.push(item);
    }
  });
  return arranged;
}

export type LayoutChange = { ksuid: string; column: string | null; row: string | null };

/** The placements that differ from what's saved, ready for PUT …/items/layout. */
export function layoutChanges(saved: PlaceableItem[], current: Record<string, Placement>): LayoutChange[] {
  return saved.flatMap((item) => {
    const placement = current[item.ksuid];
    if (!placement) return [];
    const column = blankToNull(placement.column);
    const row = blankToNull(placement.row);
    if (column === blankToNull(item.column) && row === blankToNull(item.row)) return [];
    return [{ ksuid: item.ksuid, column, row }];
  });
}

/** The table as saved: titles trimmed, blank headings dropped. */
export function cleanPricingTable(table: PricingTable): PricingTable {
  const clean = (headings: PricingTableHeading[] = []) =>
    headings
      .map((heading) => ({ key: heading.key, title: heading.title.trim() }))
      .filter((heading) => heading.title);
  return {
    enabled: table.enabled !== false,
    column_title: table.column_title?.trim() || DEFAULT_COLUMN_TITLE,
    row_title: table.row_title?.trim() || DEFAULT_ROW_TITLE,
    columns: clean(table.columns),
    rows: clean(table.rows),
  };
}
