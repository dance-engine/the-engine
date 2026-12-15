"use client";

import { useState } from "react";
import { SparklesIcon } from "./Icons";


export default function EventTicketCard({
  title,
  description,
  includes,
  price,
  priceName,
  savingsLabel,
  discountLabel,
  originalPrice,
  selected,
  included,
  includedLabel = "Included in a selected bundle",
  highlighted = false,
  disabled = false,
  actionLabel,
  onClick,
}: {
  title: string;
  description?: string;
  includes?: string[];
  price: string;
  priceName: string;
  savingsLabel?: string;
  /** Discount code note, e.g. "20% off with HALFPRICE". */
  discountLabel?: string;
  /** Pre-code price, shown struck through when `price` already has the code taken off. */
  originalPrice?: string;
  selected: boolean;
  included: boolean;
  /** Says what covers it when `included`, e.g. for a pass inside the passes chosen. */
  includedLabel?: string;
  highlighted?: boolean;
  /** Can't be clicked: sold out, or (with `included`) already covered by a selected bundle. */
  disabled?: boolean;
  actionLabel: string;
  onClick: () => void;
}) {
  const [showAllIncludes, setShowAllIncludes] = useState(false);
  const toggleIncludes = (e: React.SyntheticEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setShowAllIncludes((shown) => !shown);
  };

  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className={`group relative flex h-full min-h-[220px] flex-col overflow-hidden rounded-xl px-6 py-5 text-left transition ${
        disabled ? "cursor-not-allowed opacity-85" : "cursor-pointer hover:-translate-y-0.5"
      }`}
      style={{
        backgroundColor: "var(--area-card)",
        color: "var(--area-card-text)",
        outline: selected
          ? "2px solid var(--brand-primary)"
          : "1px solid var(--area-card-border)",
        outlineOffset: "-1px",
      }}
    >
      { disabled ? <div className="w-full h-full bg-black/50 absolute -mx-6 -my-5 flex justify-center items-center text-3xl font-bold">{included ? "Included" : "Sold Out"}</div> : null}
      {highlighted ? (
        <div className="absolute right-4 top-4 inline-flex items-center gap-2 px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.24em] text-[var(--brand-accent-on-card)]">
          <SparklesIcon className="h-4 w-4" />
          Highlighted pass
        </div>
      ) : null}
      <div className="flex flex-1 flex-col gap-5">
        <div className="grid gap-4 md:grid-cols-[1fr_auto] md:items-start">
          <div>
            <p className="text-xl font-black uppercase text-[var(--brand-accent-on-card)]">
              {title}
            </p>
            <p
              className="mt-3 text-sm leading-6"
              style={{
                color: "var(--area-card-muted)",
              }}
            >
              {description || " "}
            </p>
          </div>
          <div className="shrink-0 md:min-w-[96px]">
            {priceName !== "Default" && (
              <p className="text-right text-[11px] font-semibold uppercase tracking-[0.22em] text-[var(--brand-accent-on-card)]">
                {priceName}
              </p>
            )}
            {originalPrice ? (
              <p className="text-right text-lg font-semibold line-through opacity-60">
                {originalPrice}
              </p>
            ) : null}
            <p className="text-4xl font-black tracking-tight">{price}</p>
            {savingsLabel ? (
              <p className="mt-1 whitespace-pre-line text-right text-sm font-black text-[var(--brand-accent-on-card)]">
                {savingsLabel}
              </p>
            ) : null}
            {discountLabel ? (
              <div className="mt-2 text-right">
                <p
                  className="text-[11px] font-semibold uppercase tracking-[0.22em]"
                  style={{ color: "var(--area-card-muted)" }}
                >
                  Code Savings
                </p>
                <p className="max-w-[14rem] text-sm font-black text-[var(--brand-accent-on-card)]">
                  {discountLabel}
                </p>
              </div>
            ) : null}
          </div>
        </div>

        {includes && includes.length > 0 ? (
          <div>
            {/* The card itself is a button (it adds the pass), so this can't be one: it's a focusable
                span that works from the keyboard and doesn't also pick the pass. */}
            <span
              role="button"
              tabIndex={0}
              aria-expanded={showAllIncludes}
              onClick={toggleIncludes}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") toggleIncludes(e);
              }}
              className="inline-flex cursor-pointer items-center gap-1.5 text-sm font-semibold text-[var(--brand-accent-on-card)]"
            >
              <span className="underline underline-offset-2">
                {showAllIncludes
                  ? "Hide the included items"
                  : `Show the ${includes.length} included ${includes.length === 1 ? "item" : "items"}`}
              </span>
              <span aria-hidden="true" className={`inline-block transition-transform ${showAllIncludes ? "rotate-180" : ""}`}>
                ▾
              </span>
            </span>
            {showAllIncludes ? (
              <ul className="mt-3 grid gap-2 text-sm" style={{ color: "var(--area-card-text)" }}>
                {includes.map((item, index) => (
                  // Keyed by position: two items can share a name.
                  <li key={index} className="flex items-center gap-2">
                    <span
                      className="h-1.5 w-1.5 rounded-md"
                      style={{ backgroundColor: "var(--brand-accent-on-card)" }}
                    />
                    {item}
                  </li>
                ))}
              </ul>
            ) : null}
          </div>
        ) : null}

        <div className="mt-auto flex items-end justify-between gap-4 pt-2">
          <div
            className="min-h-[1.25rem] text-sm font-semibold"
            style={{
              color:
                included && !selected
                  ? "var(--area-card-muted)"
                  : "transparent",
            }}
          >
            {included && !selected ? includedLabel : ""}
          </div>
          <span
            className="inline-flex rounded-md px-4 py-2 text-sm font-semibold"
            style={{
              backgroundColor: selected
                ? "var(--brand-primary)"
                : "transparent",
              color: selected
                ? "var(--brand-primary-text)"
                : "var(--area-card-text)",
              outline: `1px solid ${selected ? "var(--brand-primary)" : "var(--area-card-border)"}`,
            }}
          >
            {included && !selected ? "Included" : actionLabel}
          </span>
        </div>
      </div>
    </button>
  );
}
