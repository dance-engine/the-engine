import { describe, expect, it } from "vitest";
import {
  PRICING_TABLE_KEY_MAX,
  arrangeItems,
  cellId,
  cleanPricingTable,
  defaultPricingTable,
  isPricingTableShown,
  layoutChanges,
  slugifyKey,
  uniqueKey,
  type PricingTable,
} from "./pricingTable";

const KEY_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

const table: PricingTable = {
  column_title: "Day",
  row_title: "Type",
  columns: [
    { key: "saturday", title: "Saturday" },
    { key: "sunday", title: "Sunday" },
  ],
  rows: [
    { key: "classes", title: "Classes" },
    { key: "party", title: "Party" },
  ],
};

describe("slugifyKey", () => {
  it("makes readable keys from titles", () => {
    expect(slugifyKey("Saturday 13th")).toBe("saturday-13th");
    expect(slugifyKey("Workshops & Masterclasses")).toBe("workshops-masterclasses");
    expect(slugifyKey("  Soirée!  ")).toBe("soiree");
  });

  it("falls back when the title has no letters or numbers", () => {
    expect(slugifyKey("🎉", "row")).toBe("row");
  });

  it("keeps long keys within the limit and valid", () => {
    const key = slugifyKey(`${"a".repeat(PRICING_TABLE_KEY_MAX - 1)} b`);
    expect(key.length).toBeLessThanOrEqual(PRICING_TABLE_KEY_MAX);
    expect(key).toMatch(KEY_PATTERN);
  });
});

describe("uniqueKey", () => {
  it("numbers a key that's already used", () => {
    expect(uniqueKey("Classes", [])).toBe("classes");
    expect(uniqueKey("Classes", ["classes"])).toBe("classes-2");
    expect(uniqueKey("Classes", ["classes", "classes-2"])).toBe("classes-3");
  });

  it("stays within the limit when numbering a long key", () => {
    const long = "a".repeat(PRICING_TABLE_KEY_MAX);
    const key = uniqueKey(long, [long]);
    expect(key.length).toBeLessThanOrEqual(PRICING_TABLE_KEY_MAX);
    expect(key).toMatch(KEY_PATTERN);
    expect(key).not.toBe(long);
  });
});

describe("defaultPricingTable", () => {
  it("starts a weekend event with a column per day", () => {
    const start = defaultPricingTable("2027-03-12T18:00:00", "2027-03-14T23:00:00");
    expect(start.columns).toEqual([
      { key: "friday", title: "Friday" },
      { key: "saturday", title: "Saturday" },
      { key: "sunday", title: "Sunday" },
    ]);
    expect(start).toMatchObject({ enabled: true, column_title: "Day", row_title: "Type", rows: [] });
  });

  it("leaves the columns empty for a one-day or very long event", () => {
    expect(defaultPricingTable("2027-03-12T18:00:00", "2027-03-12T23:00:00").columns).toEqual([]);
    expect(defaultPricingTable("2027-03-01T18:00:00", "2027-03-20T23:00:00").columns).toEqual([]);
    expect(defaultPricingTable().columns).toEqual([]);
  });
});

describe("isPricingTableShown", () => {
  it("needs the table switched on with at least one column and row", () => {
    expect(isPricingTableShown(undefined)).toBe(false);
    expect(isPricingTableShown(table)).toBe(true);
    expect(isPricingTableShown({ ...table, enabled: false })).toBe(false);
    expect(isPricingTableShown({ ...table, rows: [] })).toBe(false);
  });
});

describe("arrangeItems", () => {
  it("puts items in their cells, keeping the order they came in", () => {
    const { cells, unplaced, misplaced } = arrangeItems(table, [
      { ksuid: "a", column: "saturday", row: "classes" },
      { ksuid: "b", column: "sunday", row: "party" },
      { ksuid: "c", column: "saturday", row: "classes" },
    ]);
    expect(cells.get(cellId("saturday", "classes"))?.map((i) => i.ksuid)).toEqual(["a", "c"]);
    expect(cells.get(cellId("sunday", "party"))?.map((i) => i.ksuid)).toEqual(["b"]);
    expect(unplaced).toEqual([]);
    expect(misplaced).toEqual([]);
  });

  it("treats missing or blank keys as not in the table", () => {
    const { unplaced } = arrangeItems(table, [{ ksuid: "a" }, { ksuid: "b", column: "", row: " " }, { ksuid: "c", column: null, row: null }]);
    expect(unplaced.map((i) => i.ksuid)).toEqual(["a", "b", "c"]);
  });

  it("flags items whose column or row has gone, or that are only half placed", () => {
    const { misplaced, cells } = arrangeItems(table, [
      { ksuid: "removed-column", column: "friday", row: "classes" },
      { ksuid: "removed-row", column: "saturday", row: "workshops" },
      { ksuid: "half", column: "saturday" },
    ]);
    expect(misplaced.map((i) => i.ksuid)).toEqual(["removed-column", "removed-row", "half"]);
    expect(cells.size).toBe(0);
  });
});

describe("layoutChanges", () => {
  const saved = [
    { ksuid: "a", column: "saturday", row: "classes" },
    { ksuid: "b" },
    { ksuid: "c", column: "sunday", row: "party" },
  ];

  it("lists only the items that moved", () => {
    expect(
      layoutChanges(saved, {
        a: { column: "saturday", row: "classes" },
        b: { column: "sunday", row: "classes" },
        c: { column: null, row: null },
      }),
    ).toEqual([
      { ksuid: "b", column: "sunday", row: "classes" },
      { ksuid: "c", column: null, row: null },
    ]);
  });

  it("treats blank and missing as the same", () => {
    expect(layoutChanges(saved, { b: { column: "", row: "" } })).toEqual([]);
  });
});

describe("cleanPricingTable", () => {
  it("trims titles, drops blank headings and fills in the axis titles", () => {
    expect(
      cleanPricingTable({
        column_title: " ",
        columns: [{ key: "saturday", title: " Saturday " }, { key: "x", title: "  " }],
      }),
    ).toEqual({
      enabled: true,
      column_title: "Day",
      row_title: "Type",
      columns: [{ key: "saturday", title: "Saturday" }],
      rows: [],
    });
  });
});
