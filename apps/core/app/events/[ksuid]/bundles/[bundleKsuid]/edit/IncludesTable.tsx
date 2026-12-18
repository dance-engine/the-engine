'use client'
import { useEffect, useRef } from "react";
import type { ItemType } from "@dance-engine/schemas/bundle";
import { arrangeItems, cellId, type PricingTable } from "@dance-engine/ui/pricingTable";

type IncludesTableProps = {
  table: PricingTable;
  items: ItemType[];
  /** The organisation's own items (Items, not this event's): a t-shirt, a membership, a course. */
  organisationItems?: ItemType[];
  value: unknown;
  onChange: (value: string[]) => void;
  error?: string;
};

const cellClass = "border border-gray-200 dark:border-slate-700 px-2 py-2 align-top";
const headClass = "border border-gray-200 dark:border-slate-700 bg-gray-50 dark:bg-white/5 px-3 py-2 text-left font-semibold";

const priceLabel = (item: ItemType) =>
  typeof item.primary_price === "number" ? `£${(item.primary_price / 100).toFixed(2)}` : "No price";

/**
 * What a bundle includes, picked from the event's pricing table: tick items in their cells, or a whole
 * row or column at once (e.g. every class, or everything on Saturday). Items not in the table are listed
 * underneath, then the organisation's own items. Saved as the same list of item ksuids as the plain checkboxes.
 */
const IncludesTable = ({ table, items, organisationItems = [], value, onChange, error }: IncludesTableProps) => {
  const chosen = new Set(Array.isArray(value) ? (value as string[]) : []);
  const columns = table.columns ?? [];
  const rows = table.rows ?? [];
  const { cells, unplaced, misplaced } = arrangeItems(table, items);
  const outside = [...unplaced, ...misplaced];
  const inCell = (column: string, row: string) => cells.get(cellId(column, row)) ?? [];

  // Keeps the order things were ticked in; new ones go on the end.
  const setChosen = (ksuids: string[], on: boolean) => {
    const current = Array.isArray(value) ? (value as string[]) : [];
    onChange(on ? [...current, ...ksuids.filter((k) => !chosen.has(k))] : current.filter((k) => !ksuids.includes(k)));
  };

  const columnItems = (column: string) => rows.flatMap((row) => inCell(column, row.key));
  const rowItems = (row: string) => columns.flatMap((column) => inCell(column.key, row));

  return (
    <div className="space-y-4">
      <div>
        <p className="font-semibold text-gray-900 dark:text-white">Includes</p>
        <p className="text-sm text-gray-500 dark:text-gray-400">
          Tick items one by one, or tick a row or column heading to include everything in it.
        </p>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full border-collapse text-sm">
          <thead>
            <tr>
              <th className={`${headClass} text-xs uppercase tracking-wide text-gray-500`}>
                {table.row_title || "Rows"} / {table.column_title || "Columns"}
              </th>
              {columns.map((column) => (
                <th key={column.key} scope="col" className={`${headClass} min-w-44`}>
                  <GroupCheckbox label={column.title} ksuids={columnItems(column.key).map((i) => i.ksuid)} chosen={chosen} onChange={setChosen} />
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.key}>
                <th scope="row" className={headClass}>
                  <GroupCheckbox label={row.title} ksuids={rowItems(row.key).map((i) => i.ksuid)} chosen={chosen} onChange={setChosen} />
                </th>
                {columns.map((column) => (
                  <td key={column.key} className={cellClass}>
                    <ItemCheckboxes items={inCell(column.key, row.key)} chosen={chosen} onChange={setChosen} />
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {outside.length > 0 ? (
        <div>
          <p className="text-sm font-semibold text-gray-900 dark:text-white">Not in the pricing table</p>
          <div className="mt-2">
            <ItemCheckboxes items={outside} chosen={chosen} onChange={setChosen} />
          </div>
        </div>
      ) : null}

      {organisationItems.length > 0 ? (
        <div>
          <p className="text-sm font-semibold text-gray-900 dark:text-white">Organisation items</p>
          <p className="text-sm text-gray-500 dark:text-gray-400">From Items, not this event: a t-shirt, a membership or a course.</p>
          <div className="mt-2">
            <ItemCheckboxes items={organisationItems} chosen={chosen} onChange={setChosen} />
          </div>
        </div>
      ) : null}

      {error ? <p className="text-sm text-red-600">{error}</p> : null}
    </div>
  );
};

/** Ticks or unticks a whole row or column; partly ticked when only some of its items are in the bundle. */
const GroupCheckbox = ({
  label,
  ksuids,
  chosen,
  onChange,
}: {
  label: string;
  ksuids: string[];
  chosen: Set<string>;
  onChange: (ksuids: string[], on: boolean) => void;
}) => {
  const ref = useRef<HTMLInputElement>(null);
  const count = ksuids.filter((k) => chosen.has(k)).length;
  const all = ksuids.length > 0 && count === ksuids.length;
  useEffect(() => {
    if (ref.current) ref.current.indeterminate = count > 0 && !all;
  }, [count, all]);

  return (
    <label className={`flex items-center gap-2 ${ksuids.length ? "cursor-pointer" : "text-gray-400"}`}>
      <input
        ref={ref}
        type="checkbox"
        className="size-4 accent-dark-highlight"
        checked={all}
        disabled={!ksuids.length}
        onChange={(e) => onChange(ksuids, e.target.checked)}
        aria-label={`Include everything in ${label}`}
      />
      <span>{label}</span>
    </label>
  );
};

const ItemCheckboxes = ({
  items,
  chosen,
  onChange,
}: {
  items: ItemType[];
  chosen: Set<string>;
  onChange: (ksuids: string[], on: boolean) => void;
}) =>
  items.length ? (
    <ul className="space-y-1.5">
      {items.map((item) => (
        <li key={item.ksuid}>
          <label className="flex cursor-pointer items-start gap-2">
            <input
              type="checkbox"
              className="mt-0.5 size-4 accent-dark-highlight"
              checked={chosen.has(item.ksuid)}
              onChange={(e) => onChange([item.ksuid], e.target.checked)}
            />
            <span>
              <span className="font-medium text-gray-900 dark:text-white">{item.name}</span>
              <span className="block text-xs text-gray-500 dark:text-gray-400">
                {priceLabel(item)}
                {item.not_purchaseable ? " · pass only" : ""}
                {item.status && item.status !== "live" ? ` · ${item.status}` : ""}
              </span>
            </span>
          </label>
        </li>
      ))}
    </ul>
  ) : (
    <span className="text-gray-400">–</span>
  );

export default IncludesTable;
