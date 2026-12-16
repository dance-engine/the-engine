"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useAuth } from "@clerk/nextjs";
import type { EventResponseType } from "@dance-engine/schemas/events";
import { useOrgContext } from "@dance-engine/utils/OrgContext";
import useClerkSWR from "@dance-engine/utils/clerkSWR";
import { formatField } from "@dance-engine/utils/textHelpers";
import {
  arrangeItems,
  cellId,
  cleanPricingTable,
  defaultPricingTable,
  layoutChanges,
  uniqueKey,
  type Placement,
  type PricingTable,
  type PricingTableHeading,
} from "@dance-engine/ui/pricingTable";
import { MdArrowDownward, MdArrowUpward, MdClose, MdDelete, MdWarningAmber } from "react-icons/md";

type EditorItem = {
  ksuid: string;
  name: string;
  status?: string;
  primary_price?: number;
  primary_price_name?: string;
  column?: string | null;
  row?: string | null;
};

type Axis = "columns" | "rows";

const inputClass =
  "w-full rounded-md border border-gray-300 dark:border-slate-600 bg-white dark:bg-dark-background px-3 py-2 text-sm";
const selectClass =
  "rounded-md border border-gray-300 dark:border-slate-600 bg-white dark:bg-dark-background px-2 py-1 text-xs";
const cardClass = "rounded-lg border border-gray-200 dark:border-slate-700 bg-white dark:bg-dark-background p-4 sm:p-6";
const iconButtonClass =
  "shrink-0 rounded p-1 text-gray-500 hover:bg-gray-100 hover:text-gray-900 disabled:opacity-30 disabled:hover:bg-transparent dark:hover:bg-white/10 dark:hover:text-white";
const primaryButtonClass =
  "rounded-md bg-cerise-on-light px-4 py-2 text-sm font-semibold text-white disabled:cursor-not-allowed disabled:opacity-60";

/** The event's items as a list (the API may send them keyed by ksuid). Archived items can't be placed, so they're left out. */
const eventItems = (event: EventResponseType | undefined): EditorItem[] => {
  const raw = event?.items as unknown;
  const list = (Array.isArray(raw) ? raw : Object.values((raw as Record<string, unknown>) || {})) as EditorItem[];
  return list.filter((item) => item?.ksuid && item.status !== "archived");
};

const placementsOf = (items: EditorItem[]) =>
  Object.fromEntries(items.map((item) => [item.ksuid, { column: item.column ?? null, row: item.row ?? null }]));

/** Unsaved changes, kept in the browser so a failed save, a reload or a closed tab doesn't lose them. */
type Draft = { table: PricingTable; placements: Record<string, Placement>; saved_at: string };

const readDraft = (key: string): Draft | null => {
  try {
    const draft = JSON.parse(localStorage.getItem(key) || "null");
    return draft && typeof draft.table === "object" && typeof draft.placements === "object" ? draft : null;
  } catch {
    return null;
  }
};

/** A cell as a select value. Keys are slugs, so they never contain "|". */
const cellValue = (column: string, row: string) => `${column}|${row}`;
const LEAVE_OUT = "__leave_out__";

const PricingTablePageClient = ({ ksuid }: { ksuid: string }) => {
  const { activeOrg } = useOrgContext();
  const { getToken } = useAuth();
  const apiBase = process.env.NEXT_PUBLIC_DANCE_ENGINE_API;
  const eventApiUrl = useMemo(() => (activeOrg ? `${apiBase}/${activeOrg}/events/${ksuid}` : null), [apiBase, activeOrg, ksuid]);
  const { data, error, isLoading, mutate } = useClerkSWR(eventApiUrl);
  const event = data?.event as (EventResponseType & { pricing_table?: PricingTable }) | undefined;
  const savedItems = useMemo(() => eventItems(event), [event]);

  const [table, setTable] = useState<PricingTable | null>(null);
  const [placements, setPlacements] = useState<Record<string, Placement>>({});
  const [isDirty, setIsDirty] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [message, setMessage] = useState<{ text: string; error?: boolean } | null>(null);
  const [restoredAt, setRestoredAt] = useState<string | null>(null);
  const draftKey = activeOrg ? `${activeOrg}:PRICING_TABLE#${ksuid}` : null;
  const checkedForDraft = useRef(false);

  // Load what's saved, but never over unsaved changes (the event reloads when the window regains focus).
  // The first time, pick up any unsaved changes left in this browser instead.
  useEffect(() => {
    if (!event || isDirty) return;
    if (!checkedForDraft.current && draftKey) {
      checkedForDraft.current = true;
      const draft = readDraft(draftKey);
      if (draft) {
        setTable(draft.table);
        setPlacements({ ...placementsOf(savedItems), ...draft.placements });
        setIsDirty(true);
        setRestoredAt(draft.saved_at);
        return;
      }
    }
    setTable(event.pricing_table ?? null);
    setPlacements(placementsOf(savedItems));
  }, [event, savedItems, isDirty, draftKey]);

  // Keep unsaved changes in the browser as they're made.
  useEffect(() => {
    if (!isDirty || !draftKey || !table) return;
    const draft: Draft = { table, placements, saved_at: new Date().toISOString() };
    try {
      localStorage.setItem(draftKey, JSON.stringify(draft));
    } catch {
      // Storage full or blocked: the changes are still on screen.
    }
  }, [isDirty, draftKey, table, placements]);

  const discardChanges = () => {
    if (draftKey) localStorage.removeItem(draftKey);
    setRestoredAt(null);
    setMessage(null);
    setIsDirty(false); // the load effect then shows what's saved
  };

  const items = useMemo(
    () => savedItems.map((item) => ({ ...item, ...placements[item.ksuid] })),
    [savedItems, placements],
  );
  const arranged = useMemo(() => arrangeItems(table ?? {}, items), [table, items]);
  const columns = table?.columns ?? [];
  const rows = table?.rows ?? [];
  const columnTitle = table?.column_title?.trim() || "Columns";
  const rowTitle = table?.row_title?.trim() || "Rows";

  const edit = (change: () => void) => {
    change();
    setIsDirty(true);
    setMessage(null);
  };
  const updateTable = (patch: Partial<PricingTable>) => edit(() => setTable((current) => ({ ...(current ?? {}), ...patch })));
  const updateHeadings = (axis: Axis, update: (headings: PricingTableHeading[]) => PricingTableHeading[]) =>
    edit(() => setTable((current) => ({ ...(current ?? {}), [axis]: update(current?.[axis] ?? []) })));
  const place = (ksuid: string, placement: Placement) =>
    edit(() => setPlacements((current) => ({ ...current, [ksuid]: placement })));

  const addHeading = (axis: Axis, title: string) =>
    updateHeadings(axis, (headings) => [
      ...headings,
      { key: uniqueKey(title, headings.map((h) => h.key), axis === "columns" ? "column" : "row"), title: title.trim() },
    ]);

  const placeFromSelect = (ksuid: string, value: string) => {
    if (!value) return;
    if (value === LEAVE_OUT) return place(ksuid, { column: null, row: null });
    const [column, row] = value.split("|");
    place(ksuid, { column, row });
  };

  const titleOf = (axis: Axis, key: string | null | undefined) =>
    (axis === "columns" ? columns : rows).find((heading) => heading.key === key)?.title;
  const describePlace = (item: EditorItem) => {
    const part = (axis: Axis, key: string | null | undefined) =>
      !key ? "not set" : titleOf(axis, key) ?? `"${key}" (removed)`;
    return `${part("columns", item.column)} · ${part("rows", item.row)}`;
  };

  const handleSave = async () => {
    if (!event?.ksuid || !event.name || !table || !eventApiUrl) return;
    if ([...columns, ...rows].some((heading) => !heading.title.trim())) {
      setMessage({ text: "Every column and row needs a title.", error: true });
      return;
    }
    setIsSaving(true);
    setMessage(null);
    try {
      const headers = { "Content-Type": "application/json", Authorization: `Bearer ${await getToken()}` };
      const eventResponse = await fetch(eventApiUrl, {
        method: "PUT",
        headers,
        body: JSON.stringify({
          event: { ksuid: event.ksuid, name: event.name, version: event.version, pricing_table: cleanPricingTable(table) },
        }),
      });
      const eventResult = await eventResponse.json();
      if (!eventResponse.ok) {
        if (eventResponse.status === 409) {
          // Fetch the latest version, so saving again replaces the table with these changes.
          await mutate();
          throw new Error(
            "This event was changed somewhere else while you were editing. Your changes are still here: save again to keep them.",
          );
        }
        throw new Error(eventResult.error || eventResult.message || "Unable to save the pricing table.");
      }

      const changes = layoutChanges(savedItems, placements);
      if (changes.length) {
        const layoutResponse = await fetch(`${apiBase}/${activeOrg}/${ksuid}/items/layout`, {
          method: "PUT",
          headers,
          body: JSON.stringify({ items: changes }),
        });
        const layoutResult = await layoutResponse.json();
        if (!layoutResponse.ok) {
          // The table itself is saved: reload it, but keep the unsaved placements on screen to try again.
          await mutate();
          throw new Error(`The table was saved, but the items weren't moved: ${layoutResult.message || "please try again."}`);
        }
      }

      if (draftKey) localStorage.removeItem(draftKey);
      setRestoredAt(null);
      setIsDirty(false);
      await mutate();
      setMessage({ text: "Pricing table saved." });
    } catch (saveError) {
      // Nothing on screen is reset: the changes stay here (and in the browser) to save again.
      const reason = saveError instanceof Error ? saveError.message : "Unable to save the pricing table.";
      setMessage({ text: `${reason} Your changes haven't been lost.`, error: true });
    } finally {
      setIsSaving(false);
    }
  };

  if (error) {
    return <p className="w-full text-sm text-red-700 dark:text-red-300">Unable to load this event.</p>;
  }
  if (isLoading || !event) {
    return <p className="w-full text-sm text-gray-600 dark:text-dark-secondary">Loading pricing table…</p>;
  }

  if (!table) {
    return (
      <div className={`w-full ${cardClass} space-y-3`}>
        <p className="text-sm font-semibold text-gray-900 dark:text-white">{event.name} doesn&apos;t have a pricing table.</p>
        <p className="text-sm text-gray-600 dark:text-dark-secondary">
          Its items are shown as a list. Set up a table to arrange them in a grid instead.
          {defaultPricingTable(event.starts_at, event.ends_at).columns?.length
            ? " We'll start you off with a column for each day of the event."
            : ""}
        </p>
        <button
          type="button"
          className={primaryButtonClass}
          onClick={() => edit(() => setTable(defaultPricingTable(event.starts_at, event.ends_at)))}
        >
          Set up a pricing table
        </button>
      </div>
    );
  }

  // Grouped by column (e.g. Workshops), with its rows (e.g. the days) listed underneath.
  const otherCellOptions = (current?: { column?: string | null; row?: string | null }) =>
    columns.map((column) => (
      <optgroup key={column.key} label={column.title || "Untitled"}>
        {rows
          .filter((row) => !(current?.column === column.key && current?.row === row.key))
          .map((row) => (
            <option key={cellValue(column.key, row.key)} value={cellValue(column.key, row.key)}>
              {row.title || "Untitled"}
            </option>
          ))}
      </optgroup>
    ));

  const placeSelect = (item: EditorItem, label: string) => (
    <select
      aria-label={`${label} ${item.name}`}
      className={selectClass}
      value=""
      onChange={(e) => placeFromSelect(item.ksuid, e.target.value)}
      disabled={!columns.length || !rows.length}
    >
      <option value="">{label}…</option>
      {otherCellOptions(item)}
      {(item.column || item.row) && <option value={LEAVE_OUT}>Leave out of the table</option>}
    </select>
  );

  return (
    <div className="w-full space-y-6 pb-24">
      {restoredAt && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-900 dark:border-amber-700 dark:bg-amber-950/40 dark:text-amber-200">
          <span>
            These are unsaved changes from {new Date(restoredAt).toLocaleString("en-GB", { dateStyle: "medium", timeStyle: "short" })}.
            Save them, or discard them to go back to what&apos;s saved.
          </span>
          <button type="button" className="font-semibold underline" onClick={discardChanges}>
            Discard changes
          </button>
        </div>
      )}
      <div className={`${cardClass} space-y-4`}>
        <label className="flex items-start gap-3">
          <input
            type="checkbox"
            className="mt-1"
            checked={table.enabled !== false}
            onChange={(e) => updateTable({ enabled: e.target.checked })}
          />
          <span>
            <span className="block text-sm font-semibold text-gray-900 dark:text-white">Show the pricing table on the event page</span>
            <span className="block text-xs text-gray-600 dark:text-dark-secondary">
              Turn this off to go back to listing the items. The table and where items sit in it are kept.
            </span>
          </span>
        </label>
        <div className="grid gap-6 md:grid-cols-2">
          <HeadingsEditor
            label="Across the top"
            axisTitle={table.column_title ?? ""}
            axisPlaceholder="Day"
            onAxisTitleChange={(value) => updateTable({ column_title: value })}
            hint="Usually when: Friday, Saturday, Sunday, or Morning and Evening for a one-day event."
            headings={columns}
            noun="column"
            onAdd={(title) => addHeading("columns", title)}
            onChange={(update) => updateHeadings("columns", update)}
          />
          <HeadingsEditor
            label="Down the side"
            axisTitle={table.row_title ?? ""}
            axisPlaceholder="Type"
            onAxisTitleChange={(value) => updateTable({ row_title: value })}
            hint="Usually what: Classes, Workshops & Masterclasses, Party."
            headings={rows}
            noun="row"
            onAdd={(title) => addHeading("rows", title)}
            onChange={(update) => updateHeadings("rows", update)}
          />
        </div>
      </div>

      <div className={`${cardClass} space-y-3`}>
        <h2 className="text-sm font-semibold text-gray-900 dark:text-white">The table</h2>
        {!columns.length || !rows.length ? (
          <p className="text-sm text-gray-600 dark:text-dark-secondary">
            Add at least one {!columns.length ? `column (${columnTitle.toLowerCase()})` : `row (${rowTitle.toLowerCase()})`} to
            start placing items.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-sm">
              <thead>
                <tr>
                  <th className="border border-gray-200 dark:border-slate-700 bg-gray-50 dark:bg-white/5 px-3 py-2 text-left text-xs font-semibold uppercase tracking-wide text-gray-500">
                    {rowTitle} / {columnTitle}
                  </th>
                  {columns.map((column) => (
                    <th
                      key={column.key}
                      scope="col"
                      className="min-w-48 border border-gray-200 dark:border-slate-700 bg-gray-50 dark:bg-white/5 px-3 py-2 text-left font-semibold"
                    >
                      {column.title || <span className="italic text-gray-400">Untitled</span>}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {rows.map((row) => (
                  <tr key={row.key}>
                    <th
                      scope="row"
                      className="border border-gray-200 dark:border-slate-700 bg-gray-50 dark:bg-white/5 px-3 py-2 text-left align-top font-semibold"
                    >
                      {row.title || <span className="italic text-gray-400">Untitled</span>}
                    </th>
                    {columns.map((column) => {
                      const cellItems = arranged.cells.get(cellId(column.key, row.key)) ?? [];
                      const addable = items.filter((item) => !cellItems.includes(item));
                      return (
                        <td key={column.key} className="border border-gray-200 dark:border-slate-700 px-2 py-2 align-top">
                          <ul className="space-y-1.5">
                            {cellItems.map((item) => (
                              <li key={item.ksuid}>
                                <ItemChip item={item}>
                                  <button
                                    type="button"
                                    className={iconButtonClass}
                                    title={`Take ${item.name} out of the table`}
                                    onClick={() => place(item.ksuid, { column: null, row: null })}
                                  >
                                    <MdClose className="h-4 w-4" />
                                  </button>
                                </ItemChip>
                              </li>
                            ))}
                          </ul>
                          {addable.length > 0 && (
                            <select
                              aria-label={`Add an item to ${column.title} · ${row.title}`}
                              className={`${selectClass} mt-1.5 w-full text-gray-500`}
                              value=""
                              onChange={(e) => e.target.value && place(e.target.value, { column: column.key, row: row.key })}
                            >
                              <option value="">+ Add item</option>
                              {addable.map((item) => (
                                <option key={item.ksuid} value={item.ksuid}>
                                  {item.name}
                                  {item.column || item.row ? ` (now in ${describePlace(item)})` : ""}
                                </option>
                              ))}
                            </select>
                          )}
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {arranged.misplaced.length > 0 && (
        <div className="rounded-lg border border-amber-300 bg-amber-50 p-4 sm:p-6 dark:border-amber-700 dark:bg-amber-950/40 space-y-3">
          <h2 className="flex items-center gap-2 text-sm font-semibold text-amber-900 dark:text-amber-200">
            <MdWarningAmber className="h-5 w-5" /> Needs a new place ({arranged.misplaced.length})
          </h2>
          <p className="text-xs text-amber-900 dark:text-amber-200">
            These items were in a column or row that has been removed, so they aren&apos;t shown in the table. Put them
            somewhere else, or leave them out of the table.
          </p>
          <ul className="space-y-2">
            {arranged.misplaced.map((item) => (
              <li key={item.ksuid} className="flex flex-wrap items-center gap-2">
                <ItemChip item={item} />
                <span className="text-xs text-amber-900 dark:text-amber-200">Was in {describePlace(item)}</span>
                {placeSelect(item, "Move to")}
              </li>
            ))}
          </ul>
        </div>
      )}

      <div className={`${cardClass} space-y-3`}>
        <h2 className="text-sm font-semibold text-gray-900 dark:text-white">
          Not in the table ({arranged.unplaced.length})
        </h2>
        <p className="text-xs text-gray-600 dark:text-dark-secondary">
          These are shown under the table as extras, e.g. merchandise or add-ons.
        </p>
        {arranged.unplaced.length ? (
          <ul className="space-y-2">
            {arranged.unplaced.map((item) => (
              <li key={item.ksuid} className="flex flex-wrap items-center gap-2">
                <ItemChip item={item} />
                {placeSelect(item, "Put in")}
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-gray-500 dark:text-gray-400">
            {items.length ? "Every item is in the table." : "This event has no items yet."}
          </p>
        )}
      </div>

      <div className="sticky bottom-0 -mx-2 flex items-center gap-3 border-t border-gray-200 bg-white/95 px-2 py-3 dark:border-slate-700 dark:bg-dark-background/95">
        <button type="button" className={primaryButtonClass} onClick={handleSave} disabled={isSaving || !isDirty}>
          {isSaving ? "Saving…" : "Save pricing table"}
        </button>
        {isDirty && !isSaving && (
          <button type="button" className="text-sm text-gray-600 underline dark:text-dark-secondary" onClick={discardChanges}>
            Discard changes
          </button>
        )}
        {message ? (
          <p className={`text-sm ${message.error ? "text-red-700 dark:text-red-300" : "text-gray-600 dark:text-dark-secondary"}`}>
            {message.text}
          </p>
        ) : (
          isDirty && <p className="text-sm text-gray-600 dark:text-dark-secondary">You have unsaved changes.</p>
        )}
      </div>
    </div>
  );
};

/** An item as a small card: name, price and whether it's still a draft. */
const ItemChip = ({ item, children }: { item: EditorItem; children?: React.ReactNode }) => (
  <div className="flex items-start justify-between gap-2 rounded-md border border-gray-200 bg-gray-50 px-2 py-1.5 dark:border-slate-700 dark:bg-white/5">
    <div className="min-w-0">
      <p className="truncate text-sm font-medium text-gray-900 dark:text-white">{item.name}</p>
      <p className="text-xs text-gray-500 dark:text-gray-400">
        {typeof item.primary_price === "number" ? formatField(item.primary_price, "currency") : "No price"}
        {item.status && item.status !== "live" ? ` · ${item.status.replace("_", " ")}` : ""}
      </p>
    </div>
    {children}
  </div>
);

/** The columns (or rows) of the table: what they're called as a whole, and each one's title, in order. */
const HeadingsEditor = ({
  label,
  axisTitle,
  axisPlaceholder,
  onAxisTitleChange,
  hint,
  headings,
  noun,
  onAdd,
  onChange,
}: {
  label: string;
  axisTitle: string;
  axisPlaceholder: string;
  onAxisTitleChange: (value: string) => void;
  hint: string;
  headings: PricingTableHeading[];
  noun: string;
  onAdd: (title: string) => void;
  onChange: (update: (headings: PricingTableHeading[]) => PricingTableHeading[]) => void;
}) => {
  const [newTitle, setNewTitle] = useState("");
  const add = () => {
    if (!newTitle.trim()) return;
    onAdd(newTitle);
    setNewTitle("");
  };
  const move = (index: number, by: number) =>
    onChange((list) => {
      const next = [...list];
      const [moved] = next.splice(index, 1);
      if (moved) next.splice(index + by, 0, moved);
      return next;
    });

  return (
    <div className="space-y-3">
      <div>
        <h3 className="text-xs font-semibold uppercase tracking-wider text-gray-500 dark:text-gray-400">{label}</h3>
        <p className="mt-0.5 text-xs text-gray-600 dark:text-dark-secondary">{hint}</p>
      </div>
      <label className="block space-y-1">
        <span className="block text-sm font-semibold text-gray-900 dark:text-white">Heading</span>
        <input
          className={inputClass}
          value={axisTitle}
          placeholder={axisPlaceholder}
          onChange={(e) => onAxisTitleChange(e.target.value)}
        />
      </label>
      <ol className="space-y-1.5">
        {headings.map((heading, index) => (
          <li key={heading.key} className="flex items-center gap-1">
            <input
              aria-label={`${noun} ${index + 1} title`}
              // The key is fixed when the heading is added: renaming keeps its items where they are.
              title={`Stored as "${heading.key}"`}
              className={inputClass}
              value={heading.title}
              onChange={(e) =>
                onChange((list) => list.map((h, i) => (i === index ? { ...h, title: e.target.value } : h)))
              }
            />
            <button type="button" className={iconButtonClass} title="Move up" disabled={index === 0} onClick={() => move(index, -1)}>
              <MdArrowUpward className="h-4 w-4" />
            </button>
            <button
              type="button"
              className={iconButtonClass}
              title="Move down"
              disabled={index === headings.length - 1}
              onClick={() => move(index, 1)}
            >
              <MdArrowDownward className="h-4 w-4" />
            </button>
            <button
              type="button"
              className={iconButtonClass}
              title={`Remove ${heading.title || noun}: its items are kept and listed as needing a new place`}
              onClick={() => onChange((list) => list.filter((_, i) => i !== index))}
            >
              <MdDelete className="h-4 w-4" />
            </button>
          </li>
        ))}
      </ol>
      <div className="flex gap-2">
        <input
          className={inputClass}
          value={newTitle}
          placeholder={`New ${noun}`}
          onChange={(e) => setNewTitle(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              add();
            }
          }}
        />
        <button
          type="button"
          className="shrink-0 rounded-md bg-dark-background px-3 py-2 text-sm font-semibold text-white disabled:opacity-60 hover:bg-dark-highlight"
          onClick={add}
          disabled={!newTitle.trim()}
        >
          Add
        </button>
      </div>
    </div>
  );
};

export default PricingTablePageClient;
