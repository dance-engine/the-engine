"use client";

import { useContext, useState } from "react";
import { HighlightIconContext } from "./contexts/HighlightIconContext";
import { SparklesIcon } from "./Icons";


/** The card colour made deeper in oklch: lower lightness, a touch more chroma, the same hue. */
const DEEP_CARD = "oklch(from var(--area-card) min(calc(l * 0.6), 0.35) calc(c * 3.0) h)";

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
  const highlightIcon = useContext(HighlightIconContext);
  const toggleIncludes = (e: React.SyntheticEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setShowAllIncludes((shown) => !shown);
  };

  // Shown as a band across the top of the card: the highlight colour for what was picked, a deeper shade of
  // the card's own colour for what's only covered by it (a blue card gets a dark blue band).
  const banner = selected ? "✓ Selected" : included ? includedLabel : undefined;
  const bannerStyle = selected
    ? { backgroundColor: "var(--brand-primary)", color: "var(--brand-primary-text)" }
    : {
        // Same hue, a little richer, and dark enough for white text: at most 0.35 lightness, and always
        // darker than the card so it shows on dark themes too. Grey cards stay grey (no colour to enrich).
        backgroundImage: `linear-gradient(${DEEP_CARD}, ${DEEP_CARD})`,
        // For browsers without relative colours, which drop the line above: the card mixed with black.
        backgroundColor: "color-mix(in srgb, var(--area-card) 40%, black)",
        color: "white",
      };

  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className={`group relative flex h-full flex-col overflow-hidden rounded-xl px-5 pb-4 text-left transition ${highlighted ? "pt-10" : "pt-6"} ${
        disabled ? "cursor-not-allowed opacity-85" : "cursor-pointer hover:-translate-y-0.5"
      }`}
      style={{
        backgroundColor: highlighted
          ? "color-mix(in srgb, var(--brand-accent) 10%, var(--area-card))"
          : "var(--area-card)",
        color: "var(--area-card-text)",
        outline: selected
          ? "2px solid var(--brand-primary)"
          : highlighted
            ? "2px solid var(--brand-accent)"
            : "1px solid var(--area-card-border)",
        outlineOffset: "-1px",
      }}
    >
      {/* Included cards say so in the band across the top; only a sold-out card is covered over. */}
      { disabled && !included ? <div className="absolute inset-0 flex items-center justify-center bg-black/50 text-3xl font-bold">Sold Out</div> : null}
      {banner ? (
        // Edge to edge over the top padding; the card's rounded corners (overflow-hidden) curve its top.
        <div
          className="absolute inset-x-0 top-0 truncate px-5 py-0.5 text-[11px] font-black uppercase tracking-[0.18em]"
          style={bannerStyle}
        >
          {banner}
        </div>
      ) : highlighted ? (
        // A filled tag in the corner, not a band across the top, so it doesn't look like a pass that's been picked.
        <div className="absolute right-0 top-0 inline-flex items-center gap-2 rounded-bl-xl bg-(--brand-accent) px-4 py-1.5 text-xs font-black uppercase tracking-[0.18em] text-(--brand-accent-text)">
          {highlightIcon ?? <SparklesIcon className="h-4 w-4" />}
          Highlighted pass
        </div>
      ) : null}

      {/* Title and price share the top line; the description runs the full width under them. */}
      <div className="flex items-start justify-between gap-4">
        <p className="min-w-0 text-xl font-black uppercase leading-tight text-[var(--brand-accent-on-card)]">
          {title}
        </p>
        <div className="shrink-0 text-right">
          {priceName !== "Default" && (
            <p className="text-[11px] font-semibold uppercase tracking-[0.22em] text-[var(--brand-accent-on-card)]">
              {priceName}
            </p>
          )}
          {originalPrice ? (
            <p className="text-base font-semibold leading-tight line-through opacity-60">
              {originalPrice}
            </p>
          ) : null}
          <p className="text-3xl font-black leading-none tracking-tight">{price}</p>
          {savingsLabel ? (
            <p className="mt-1 whitespace-pre-line text-sm font-black text-[var(--brand-accent-on-card)]">
              {savingsLabel}
            </p>
          ) : null}
          {discountLabel ? (
            <div className="mt-1">
              <p
                className="text-[11px] font-semibold uppercase tracking-[0.22em]"
                style={{ color: "var(--area-card-muted)" }}
              >
                Code Savings
              </p>
              <p className="ml-auto max-w-[14rem] text-sm font-black text-[var(--brand-accent-on-card)]">
                {discountLabel}
              </p>
            </div>
          ) : null}
        </div>
      </div>
      {description ? (
        <p className="mt-2 text-sm leading-snug" style={{ color: "var(--area-card-muted)" }}>
          {description}
        </p>
      ) : null}

      {/* The "show included items" toggle and the add button share a line; the list opens below them. */}
      <div className="mt-auto flex items-center justify-between gap-3 pt-3">
        {includes && includes.length > 0 ? (
          // The card itself is a button (it adds the pass), so this can't be one: it's a focusable
          // span that works from the keyboard and doesn't also pick the pass.
          <span
            role="button"
            tabIndex={0}
            aria-expanded={showAllIncludes}
            onClick={toggleIncludes}
            onKeyDown={(e) => {
              if (e.key === "Enter" || e.key === " ") toggleIncludes(e);
            }}
            className="inline-flex min-w-0 cursor-pointer items-center gap-1 text-xs font-semibold tracking-tight text-[var(--brand-accent-on-card)]"
          >
            <span className="underline underline-offset-2">
              {showAllIncludes
                ? "Hide the included items"
                : `Show the ${includes.length} included ${includes.length === 1 ? "item" : "items"}`}
            </span>
            <span
              aria-hidden="true"
              className={`inline-block text-2xl leading-none transition-transform ${showAllIncludes ? "rotate-180" : ""}`}
            >
              ▾
            </span>
          </span>
        ) : (
          <span />
        )}
        <span
          className="inline-flex shrink-0 rounded-md px-3 py-1.5 text-sm font-semibold"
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

      {includes && includes.length > 0 && showAllIncludes ? (
        <ul className="mt-2 grid gap-x-4 gap-y-1 text-xs sm:grid-cols-2" style={{ color: "var(--area-card-text)" }}>
          {includes.map((item, index) => (
            // Keyed by position: two items can share a name.
            <li key={index} className="flex items-center gap-2">
              <span
                className="h-1.5 w-1.5 shrink-0 rounded-md"
                style={{ backgroundColor: "var(--brand-accent-on-card)" }}
              />
              {item}
            </li>
          ))}
        </ul>
      ) : null}
    </button>
  );
}
