"use client";

import { useEffect, useState, useRef, type ReactNode } from "react";
import Link from "next/link";
import type { TicketOptions } from "../../buildTicketOptions";
import type { PriceTier } from "../../lib/eventPricing";

export function PricingTierSelector({
  pricingTier,
  onTogglePricingTier,
}: {
  pricingTier: PriceTier;
  onTogglePricingTier: () => void;
}) {
  return (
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
  );
}

export default function TicketingLayout({
  passOnly,
  hasBundleCards,
  bundleFallbackAsCards,
  highlightBundleKsuid,
  passes,
  singles,
  pricingTable,
  checkout,
  tier,
}: Pick<
  TicketOptions,
  | "passOnly"
  | "hasBundleCards"
  | "bundleFallbackAsCards"
  | "highlightBundleKsuid"
> & {
  passes: {
    id: string;
    highlighted: boolean;
    saving?: string;
    card: ReactNode;
    preview: (active: boolean) => void;
  }[];
  singles: ReactNode[];
  pricingTable: ReactNode;
  checkout: ReactNode;
  tier: ReactNode;
}) {
  const besidePasses = useRef<HTMLDivElement>(null);
  const besidePassesTop = useStickyTop(besidePasses);
  return (
    <div className="space-y-8">
      <section id="ticket-options" className="p-6">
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

          {tier}
        </div>

        <div
          className={
            passOnly
              ? "mt-8 grid gap-10 lg:grid-cols-[minmax(0,1fr)_min-content] lg:items-start"
              : undefined
          }
        >
          {hasBundleCards || bundleFallbackAsCards ? (
            <div className={passOnly ? undefined : "mt-8"}>
              <div className="mb-4 flex items-center justify-between gap-4">
                <h3
                  className="text-xl font-black tracking-tight"
                  style={{ color: "var(--area-page-text)" }}
                >
                  {bundleFallbackAsCards ? "Tickets" : "Bundles"}
                </h3>
                <Link
                  href="#checkout"
                  className="text-sm font-semibold text-[var(--brand-primary-on-page)]"
                >
                  Jump to checkout
                </Link>
              </div>

              <div
                className={`grid gap-5 ${
                  passOnly
                    ? "md:grid-cols-2 lg:grid-cols-1 xl:grid-cols-2"
                    : highlightBundleKsuid
                      ? "lg:grid-cols-2"
                      : "md:grid-cols-2 xl:grid-cols-3"
                }`}
              >
                {bundleFallbackAsCards
                  ? singles
                  : passes.map((bundle) => {
                      return (
                        <div
                          key={bundle.id}
                          onMouseEnter={() => bundle.preview(true)}
                          onMouseLeave={() => bundle.preview(false)}
                          onFocus={() => bundle.preview(true)}
                          onBlur={() => bundle.preview(false)}
                          className={`flex flex-col gap-3 ${
                            bundle.highlighted
                              ? passOnly
                                ? "md:col-span-2 lg:col-span-1 xl:col-span-2"
                                : "md:col-span-2 lg:col-span-2"
                              : ""
                          }`}
                        >
                          {bundle.card}
                          {bundle.saving ? (
                            <p
                              className="px-2 text-sm font-semibold"
                              style={{ color: "var(--area-page-muted)" }}
                            >
                              Saves {bundle.saving} compared with buying
                              separately
                            </p>
                          ) : null}
                        </div>
                      );
                    })}
              </div>
            </div>
          ) : null}

          {pricingTable ? (
            <div
              ref={passOnly ? besidePasses : undefined}
              className={passOnly ? "mt-4 lg:sticky lg:mt-0" : "mt-12"}
              style={passOnly ? { top: besidePassesTop } : undefined}
            >
              {/* The same size as the section's main heading. */}
              <h3
                className={`${passOnly ? "text-xl" : "text-3xl"} font-black tracking-tight`}
                style={{ color: "var(--area-page-text)" }}
              >
                {hasBundleCards ? "Pass Selector" : "Tickets"}
              </h3>
              <p
                className="mt-2 text-sm"
                style={{ color: "var(--area-page-muted)" }}
              >
                {hasBundleCards
                  ? "Pick what you'd like and we'll find the best pass for it, or point at a pass to see what it covers."
                  : "Pick the sessions you'd like from the table."}
              </p>
              <div className="mt-6">{pricingTable}</div>
              {passOnly && checkout ? (
                <div className="mt-8">{checkout}</div>
              ) : null}
            </div>
          ) : !bundleFallbackAsCards && singles.length > 0 ? (
            <div className="mt-12">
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

              <div className="mt-6 grid gap-5 md:grid-cols-2 xl:grid-cols-3">
                {singles}
              </div>
            </div>
          ) : null}
        </div>
      </section>
      {!passOnly && checkout}
    </div>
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
      setTop(
        Math.min(
          STICKY_GAP,
          window.innerHeight - element.offsetHeight - STICKY_GAP,
        ),
      );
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
