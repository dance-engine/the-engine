"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import { BundleTypeExtended, ItemType } from "@dance-engine/schemas/bundle";
import { EventModelType } from "@dance-engine/schemas/events";
import {
  formatPounds,
  getPriceInCents,
  includedItem,
  getPriceName,
  hasStudentPricing,
  isPassOnlyPricingTable,
  isSoldOnItsOwn,
  PriceTier,
} from "./lib/eventPricing";
import EventTicketCard from "./EventTicketCard";
import JumpToCartTab from "./JumpToCartTab";
import PricingCardGrid from "./PricingCardGrid";
import PricingDotGrid from "./PricingDotGrid";
import { isPricingTableShown } from "../pricingTable/pricingTable";
import { getCardDiscount, type DiscountPreview } from "./lib/discount";

export default function EventTicketOptionsSection({
  event,
  orderedBundles,
  items,
  highlightBundleKsuid,
  selectedBundleIds,
  selectedItemIds,
  includedItemIds,
  pricingTier,
  onToggleBundle,
  onToggleItem,
  requestedItemIds,
  onTogglePricingTier,
  discount,
  selectionPanel,
  tabbed = false,
  summaryBeside = false,
}: {
  event: EventModelType;
  orderedBundles: BundleTypeExtended[];
  items: ItemType[];
  highlightBundleKsuid?: string;
  selectedBundleIds: Set<string>;
  selectedItemIds: Set<string>;
  includedItemIds: Set<string>;
  pricingTier: PriceTier;
  onToggleBundle: (bundle: BundleTypeExtended) => void;
  onToggleItem: (item: ItemType) => void;
  /** Items the customer asked for (picked, or in a pass they ticked), as opposed to ones a pass brings along. */
  requestedItemIds?: Set<string>;
  onTogglePricingTier: () => void;
  /** ?code= discount, shown on the cards it applies to. */
  discount?: DiscountPreview;
  /** What's being picked, with Add to cart: under the pass selector (in its column beside the passes, if any). */
  selectionPanel?: ReactNode;
  /** Show passes and individual tickets one at a time, with buttons to switch, when the event sells both. */
  tabbed?: boolean;
  /** On wide screens, one pass per row with the selection panel beside the tickets, kept in view. */
  summaryBeside?: boolean;
}) {
  /**
   * `fullValue` is what the card would cost without any saving: for a bundle,
   * its items bought separately. It's shown struck through whenever the bundle
   * saving and/or the code bring the price below it.
   */
  const priceProps = (
    entity: ItemType | BundleTypeExtended,
    fullValue?: number,
  ) => {
    const basePrice = getPriceInCents(entity, pricingTier);
    const cardDiscount = getCardDiscount(discount, entity, basePrice);
    const finalPrice = cardDiscount?.discountedPrice ?? basePrice;
    const crossedOut = Math.max(fullValue || 0, basePrice);
    return {
      price: formatPounds(finalPrice),
      originalPrice: crossedOut > finalPrice ? formatPounds(crossedOut) : undefined,
      discountLabel: cardDiscount?.label,
    };
  };
  // Bundle-only items are named on their bundles' cards, but can't be picked on their own.
  const singleItems = items.filter((item) => isSoldOnItsOwn(item));
  // With a pricing table switched on, items are laid out in it rather than listed.
  const pricingTable = isPricingTableShown(event.pricing_table) ? event.pricing_table : null;
  // When nothing in the table can be bought on its own, the passes go on the left (on wide screens) and a
  // dot grid of what they cover on the right, kept in view so pointing at a pass outlines its dots.
  const passOnly = isPassOnlyPricingTable(pricingTable, items);
  const [tab, setTab] = useState<"passes" | "items">("passes");
  const showTabs = tabbed && orderedBundles.length > 0 && (Boolean(pricingTable) || singleItems.length > 0);
  const showPasses = !showTabs || tab === "passes";
  const showItems = !showTabs || tab === "items";
  const sideBySide = passOnly && !showTabs && !summaryBeside;
  // Anywhere but beside the passes, the table has room for cards that name and price each item.
  const PricingGrid = sideBySide ? PricingDotGrid : PricingCardGrid;
  // The column beside the passes (dot grid and order summary, or just the summary) stays in view as they scroll by.
  const besidePasses = useRef<HTMLDivElement>(null);
  const besidePassesTop = useStickyTop(besidePasses);
  // Beside the dot grid, passes run from the dearest down (by the price shown); a highlighted pass stays first.
  const bundleCards = passOnly
    ? [...orderedBundles].sort(
        (a, b) =>
          Number(b.ksuid === highlightBundleKsuid) - Number(a.ksuid === highlightBundleKsuid) ||
          getPriceInCents(b, pricingTier) - getPriceInCents(a, pricingTier),
      )
    : orderedBundles;
  const hasBundleCards = orderedBundles.length > 0;
  const bundleFallbackAsCards = !hasBundleCards && singleItems.length > 0 && !pricingTable;
  // The pass being looked at: its items are outlined in the pricing table.
  const [previewBundleKsuid, setPreviewBundleKsuid] = useState<string | null>(null);
  // The cheapest pass price for each item: items only sold in a pass can be picked in the table, and
  // the cheapest pass that has them is chosen.
  const cheapestPassFor = new Map<string, number>();
  for (const bundle of orderedBundles) {
    const price = getPriceInCents(bundle, pricingTier);
    for (const itemKsuid of bundle.includes || []) {
      const current = cheapestPassFor.get(itemKsuid);
      if (current === undefined || price < current) cheapestPassFor.set(itemKsuid, price);
    }
  }
  const previewItemIds = new Set(
    orderedBundles.find((bundle) => bundle.ksuid === previewBundleKsuid)?.includes ?? [],
  );

  const singleItemCard = (item: ItemType) => {
    const isSelected = selectedItemIds.has(item.ksuid);
    const isIncluded = includedItemIds.has(item.ksuid);
    return (
      <EventTicketCard
        key={item.ksuid}
        title={item.name}
        description={item.description}
        {...priceProps(item)}
        priceName={getPriceName(item, pricingTier)}
        selected={isSelected}
        included={isIncluded}
        disabled={isIncluded && !isSelected}
        actionLabel={isSelected ? "Selected" : "Add item"}
        onClick={() => {
          if (!isIncluded || isSelected) {
            onToggleItem(item);
          }
        }}
      />
    );
  };
  const showStudentToggle = [...orderedBundles, ...items].some((entry) =>
    hasStudentPricing(entry),
  );

  return (
    <section id="ticket-options" className="p-6">
      <JumpToCartTab />
      <div className="flex flex-col gap-4 pb-6 md:flex-row md:items-end md:justify-between">
        <div>
          <p
            className="text-xs font-semibold uppercase tracking-[0.28em]"
            style={{ color: "var(--area-page-muted)" }}
          >
            Ticket options
          </p>
          <h2
            className="mt-2 text-3xl font-black tracking-tight"
            style={{ color: "var(--area-page-text)" }}
          >
            Choose the best way to attend
          </h2>
        </div>       

        {showStudentToggle ? (
          <label
            className="inline-flex items-center gap-3 px-4 py-3 text-sm font-semibold"
            style={{ color: "var(--area-page-text)" }}
          >
            <span>Student pricing</span>
            <button
              type="button"
              aria-pressed={pricingTier === "student"}
              onClick={onTogglePricingTier}
              className={`relative h-7 w-12 cursor-pointer rounded-full transition ${pricingTier === "student" ? "" : "bg-(--area-page-border)"}`}
              style={
                pricingTier === "student"
                  ? { backgroundColor: "var(--brand-primary)" }
                  : undefined
              }
            >
              <span
                className={`absolute top-1 h-5 w-5 rounded-full bg-white transition ${pricingTier === "student" ? "left-6" : "left-1"}`}
              />
            </button>
          </label>
        ) : null}
      </div>

      {showTabs ? (
        <div
          role="group"
          aria-label="Ways to choose tickets"
          className="flex gap-6 border-b"
          style={{ borderColor: "var(--area-page-border)" }}
        >
          {(
            [
              ["passes", "Choose a pass"],
              ["items", pricingTable ? "Build by session" : "Individual tickets"],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              aria-pressed={tab === key}
              onClick={() => setTab(key)}
              className="-mb-px cursor-pointer border-b-2 py-3 text-base font-bold transition"
              style={
                tab === key
                  ? { borderColor: "var(--brand-primary-on-page)", color: "var(--area-page-text)" }
                  : { borderColor: "transparent", color: "var(--area-page-muted)" }
              }
            >
              {label}
            </button>
          ))}
        </div>
      ) : null}

      <div className={summaryBeside ? "grid gap-x-10 lg:grid-cols-[minmax(0,1fr)_22rem] lg:items-start" : undefined}>
      <div
        className={sideBySide ? "mt-8 grid gap-10 lg:grid-cols-[minmax(0,1fr)_min-content] lg:items-start" : undefined}
      >
      {showPasses && (hasBundleCards || bundleFallbackAsCards) ? (
      <div className={sideBySide ? undefined : "mt-8"}>
        <div className="mb-4 flex items-center justify-between gap-4">
          <h3
            className="text-xl font-black tracking-tight"
            style={{ color: "var(--area-page-text)" }}
          >
            {bundleFallbackAsCards ? "Tickets" : "Bundles"}
          </h3>
          <Link
            href="#checkout"
            className="hidden text-sm font-semibold text-[var(--brand-primary-on-page)] md:inline"
          >
            Jump to cart
          </Link>
        </div>

        <div
          className={`grid gap-5 ${
            sideBySide
              ? "md:grid-cols-2 lg:grid-cols-1 xl:grid-cols-2"
              : summaryBeside
                ? ""
                : highlightBundleKsuid
                  ? "lg:grid-cols-2"
                  : "md:grid-cols-2 xl:grid-cols-3"
          }`}
        >
          {bundleFallbackAsCards
            ? singleItems.map((item) => (
                <EventTicketCard
                  key={item.ksuid}
                  title={item.name}
                  description={item.description}
                  {...priceProps(item)}
                  priceName={getPriceName(item, pricingTier)}
                  selected={selectedItemIds.has(item.ksuid)}
                  included={false}
                  actionLabel={
                    selectedItemIds.has(item.ksuid) ? "Selected" : "Select"
                  }
                  onClick={() => onToggleItem(item)}
                  disabled={item.status !== "live"}
                />
              ))
            : bundleCards.map((bundle) => {
                const includedNames = bundle.includes
                  .map((itemKsuid) => includedItem(event, itemKsuid)?.name)
                  .filter((name): name is string => Boolean(name));
                const isSelected = selectedBundleIds.has(bundle.ksuid);
                // Everything in it is already in the passes chosen, so it adds nothing.
                const isContained =
                  !isSelected &&
                  bundle.includes.length > 0 &&
                  bundle.includes.every((itemKsuid) => includedItemIds.has(itemKsuid));
                const individualValue = bundle.includes.reduce(
                  (sum, itemKsuid) =>
                    sum +
                    getPriceInCents(includedItem(event, itemKsuid), pricingTier),
                  0,
                );
                const bundleSavings = Math.max(
                  0,
                  individualValue - getPriceInCents(bundle, pricingTier),
                );

                return (
                  <div
                    key={bundle.ksuid}
                    onMouseEnter={() => setPreviewBundleKsuid(bundle.ksuid)}
                    onMouseLeave={() => setPreviewBundleKsuid(null)}
                    onFocus={() => setPreviewBundleKsuid(bundle.ksuid)}
                    onBlur={() => setPreviewBundleKsuid(null)}
                    className={`flex flex-col gap-3 ${
                      bundle.ksuid === highlightBundleKsuid && !summaryBeside
                        ? sideBySide
                          ? "md:col-span-2 lg:col-span-1 xl:col-span-2"
                          : "md:col-span-2 lg:col-span-2"
                        : ""
                    }`}
                  >
                    <EventTicketCard
                      title={bundle.name}
                      description={bundle.description}
                      includes={includedNames}
                      {...priceProps(bundle, individualValue)}
                      priceName={getPriceName(bundle, pricingTier)}
                      savingsLabel={
                        bundleSavings > 0
                          ? `Bundle saves\n${formatPounds(bundleSavings)}`
                          : undefined
                      }
                      selected={isSelected}
                      included={isContained}
                      includedLabel="Contained in your pass"
                      highlighted={bundle.ksuid === highlightBundleKsuid}
                      actionLabel={isSelected ? "Selected" : "Add bundle"}
                      // Not disabled, so its "Show more" still works; ticking it would change nothing.
                      onClick={() => {
                        if (!isContained) onToggleBundle(bundle);
                      }}
                    />
                    {bundleSavings > 0 ? (
                      <p
                        className="px-2 text-sm font-semibold"
                        style={{ color: "var(--area-page-muted)" }}
                      >
                        Saves {formatPounds(bundleSavings)} compared with buying
                        separately
                      </p>
                    ) : null}
                  </div>
                );
              })}
        </div>
      </div>

      ) : null}

      {!showItems ? null : pricingTable ? (
        <div
          ref={sideBySide ? besidePasses : undefined}
          className={sideBySide ? "mt-4 lg:sticky lg:mt-0" : showTabs ? "mt-8" : "mt-12"}
          style={sideBySide ? { top: besidePassesTop } : undefined}
        >
          {/* The same size as the section's main heading. */}
          <h3
            className={`${sideBySide ? "text-xl" : "text-3xl"} font-black tracking-tight`}
            style={{ color: "var(--area-page-text)" }}
          >
            {hasBundleCards ? "Pass Selector" : "Tickets"}
          </h3>
          <p
            className="mt-2 text-sm"
            style={{ color: "var(--area-page-muted)" }}
          >
            {hasBundleCards
              ? showTabs
                ? "Pick what you'd like and we'll find the best pass for it."
                : "Pick what you'd like and we'll find the best pass for it, or point at a pass to see what it covers."
              : "Pick the sessions you'd like from the table."}
          </p>
          <div className="mt-6">
            <PricingGrid
              table={pricingTable}
              items={items}
              selectedItemIds={selectedItemIds}
              includedItemIds={includedItemIds}
              previewItemIds={previewItemIds}
              cheapestPassFor={cheapestPassFor}
              pricingTier={pricingTier}
              onToggleItem={onToggleItem}
              requestedItemIds={requestedItemIds ?? selectedItemIds}
              showValue={!passOnly}
            />
          </div>
          {sideBySide && selectionPanel ? <div className="mt-6">{selectionPanel}</div> : null}

        </div>
      ) : !bundleFallbackAsCards && singleItems.length > 0 ? (
        <div className={showTabs ? "mt-8" : "mt-12"}>
          <h3
            className="text-xl font-black tracking-tight"
            style={{ color: "var(--area-page-text)" }}
          >
            Single items
          </h3>
          <p
            className="mt-2 text-sm"
            style={{ color: "var(--area-page-muted)" }}
          >
            Prefer to build your own? Add individual items below.
          </p>

          <div className={`mt-6 grid gap-5 md:grid-cols-2 ${summaryBeside ? "" : "xl:grid-cols-3"}`}>
            {singleItems.map(singleItemCard)}
          </div>
        </div>
      ) : null}
      </div>
      {!sideBySide && selectionPanel ? (
        <div
          ref={summaryBeside ? besidePasses : undefined}
          className={summaryBeside ? "mt-8 min-w-0 lg:sticky" : "mt-8"}
          style={summaryBeside ? { top: besidePassesTop } : undefined}
        >
          {selectionPanel}
        </div>
      ) : null}
      </div>
    </section>
  );
}

const STICKY_GAP = 24;

/**
 * The `top` for a sticky column: 24px from the top of the window if it fits, otherwise far enough up that
 * its bottom sits 24px above the window's bottom. So a column taller than the window scrolls with the page
 * until its end (e.g. the order total) is in view, and only then stays put.
 */
function useStickyTop(ref: React.RefObject<HTMLElement | null>) {
  const [top, setTop] = useState(STICKY_GAP);
  useEffect(() => {
    const element = ref.current;
    if (!element) return;
    const update = () =>
      setTop(Math.min(STICKY_GAP, window.innerHeight - element.offsetHeight - STICKY_GAP));
    update();
    const observer = new ResizeObserver(update);
    observer.observe(element);
    window.addEventListener("resize", update);
    return () => {
      observer.disconnect();
      window.removeEventListener("resize", update);
    };
  }, [ref]);
  return top;
}
