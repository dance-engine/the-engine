"use client";

import { useStickyTop } from "../useStickyTop";
import { useRef, type ComponentProps } from "react";
import { format } from "date-fns";
import type { EventTheme, EventThemeComponents } from "..";
import { defaultEventTheme } from "../default";
import "./bold.css";

type Props<K extends keyof EventThemeComponents> = ComponentProps<
  EventThemeComponents[K]
>;

function PageLayout({
  hero,
  facts,
  gallery,
  booking,
  description,
  venue,
}: Props<"PageLayout">) {
  return (
    <div className="de-bold">
      <header>
        {hero}
        {facts}
      </header>
      <div className="b-wrap">{booking}</div>
      {gallery}
      {(description || venue) && (
        <div className="b-info">
          <div className="b-wrap">
            {description}
            {venue}
          </div>
        </div>
      )}
    </div>
  );
}

function Hero({
  title,
  heroLogo,
  bannerImage,
  organisationName,
}: Props<"Hero">) {
  const longest = Math.max(...title.split(/\s+/).map((word) => word.length), 7);
  return (
    <div className="b-poster">
      <div className="b-wrap">
        <div className="b-title">
          <p className="b-label">
            <span aria-hidden>✦</span> {organisationName} presents
          </p>
          <h1
            style={{
              fontSize: `clamp(2.3rem, ${Math.min(title.length > 32 ? 14 : 24, 155 / longest)}cqi, 10rem)`,
            }}
          >
            {title}
          </h1>
          <svg viewBox="0 0 300 28" aria-hidden="true" width="240">
            <path
              d="M3 23 Q80 2 282 3 Q173 9 91 25 Q206 10 297 17"
              fill="none"
              stroke="currentColor"
              strokeWidth="5"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        </div>
        <div className="b-album">
          <div aria-hidden className="b-disc">
            <i />
          </div>
          <div className="b-sleeve">
            {bannerImage && (
              <img className="b-cover" src={bannerImage} alt="" />
            )}
            {heroLogo && /^https:\/\//.test(heroLogo) ? (
              <span className={bannerImage ? "b-sticker" : "b-logo"}>
                <img src={heroLogo} alt={organisationName} />
              </span>
            ) : (
              !bannerImage && <span aria-hidden>♫</span>
            )}
          </div>
          <svg className="b-sparks" viewBox="0 0 100 90" aria-hidden>
            <path
              fill="currentColor"
              d="M41 0Q43 39 82 41Q43 43 41 82Q39 43 0 41Q39 39 41 0M83 51Q84 69 100 70Q84 71 83 89Q82 71 66 70Q82 69 83 51"
            />
          </svg>
        </div>
      </div>
    </div>
  );
}

function FactsPanel({
  start,
  startDate,
  endDate,
  showEndDate,
  timeRange,
  location,
  showBookingCta = true,
  highlightedPassLabel,
  bookingTargetId = "ticket-options",
  showWaitlistCta,
}: Props<"FactsPanel">) {
  return (
    <div className="b-facts">
      <div className="b-wrap">
        <div>
          <span className="b-label">When</span>
          {showEndDate && startDate && endDate ? (
            <>
              <strong>{format(startDate, "EEE d MMM yyyy, h:mm a")}</strong>
              <span>to {format(endDate, "EEE d MMM yyyy, h:mm a")}</span>
            </>
          ) : (
            <>
              <strong>{start}</strong>
              <span>{timeRange}</span>
            </>
          )}
        </div>
        <div>
          <span className="b-label">Where</span>
          <strong>{location?.name || "Venue TBC"}</strong>
          <span>{location?.address}</span>
        </div>
        {showBookingCta ? (
          <a className="b-action" href={`#${bookingTargetId}`}>
            {highlightedPassLabel} ↓
          </a>
        ) : showWaitlistCta ? (
          <a className="b-action" href="/join">
            Join waitlist →
          </a>
        ) : null}
      </div>
    </div>
  );
}

function TicketCard({
  title,
  description,
  price,
  priceName,
  originalPrice,
  discountLabel,
  includes,
  selected,
  included,
  includedLabel,
  disabled,
  highlighted,
  actionLabel,
  onClick,
}: Props<"TicketCard">) {
  return (
    <article
      className="b-ticket"
      data-active={selected}
      data-featured={highlighted}
    >
      <button
        type="button"
        disabled={disabled || (included && !selected)}
        aria-pressed={selected}
        onClick={onClick}
      >
        <span className="b-label">
          {highlighted ? "★ " : ""}
          {priceName}
        </span>
        <strong>{title}</strong>
        {description && <span>{description}</span>}
        {discountLabel && <b>{discountLabel}</b>}
        <span className="b-stub">
          <span>
            {originalPrice && <s>{originalPrice}</s>} {price}
          </span>
          <span>
            {selected
              ? "✓ Selected"
              : included
                ? includedLabel || "Included"
                : disabled
                  ? "Sold out"
                  : "+ " + actionLabel}
          </span>
        </span>
      </button>
      {!!includes?.length && (
        <details>
          <summary>
            {includes.length} included{" "}
            {includes.length === 1 ? "item" : "items"}
          </summary>
          <ul>
            {includes.map((item, i) => (
              <li key={i}>{item}</li>
            ))}
          </ul>
        </details>
      )}
    </article>
  );
}

function TicketingLayout({
  tier,
  passes,
  singles,
  pricingTable,
  checkout,
  passOnly,
  bundleFallbackAsCards,
}: Props<"TicketingLayout">) {
  const side = useRef<HTMLDivElement>(null);
  const top = useStickyTop(side);
  return (
    <section id="ticket-options" className="b-book">
      <div className="b-heading">
        <h2>{passes.length ? "Pick your pass" : "Get tickets"}</h2>
        {tier}
        <a className="b-label" href="#checkout">
          Your order ↓
        </a>
      </div>
      <div className={passOnly ? "b-columns" : ""}>
        <div>
          {passes.length > 0 && (
            <div className="b-cards">
              {passes.map(({ id, card, preview, saving }) => (
                <div
                  key={id}
                  onMouseEnter={() => preview(true)}
                  onMouseLeave={() => preview(false)}
                  onFocus={() => preview(true)}
                  onBlur={() => preview(false)}
                >
                  {card}
                  {saving && (
                    <p className="b-save">
                      Save {saving} compared with buying separately
                    </p>
                  )}
                </div>
              ))}
            </div>
          )}
          {!pricingTable && singles.length > 0 && (
            <>
              {!bundleFallbackAsCards && <h3>Single tickets</h3>}
              <div className="b-cards">{singles}</div>
            </>
          )}
        </div>
        <div
          className="b-side"
          ref={side}
          style={passOnly ? { top } : undefined}
        >
          {pricingTable && (
            <div className="b-grid">
              <h3>{passes.length ? "Pass selector" : "Sessions"}</h3>
              <p>
                {passes.length
                  ? "Pick sessions to find the best pass, or point at a pass to see what’s included."
                  : "Select the sessions you want to attend."}
              </p>
              {pricingTable}
            </div>
          )}
          {checkout}
        </div>
      </div>
    </section>
  );
}

function OrderSummary(props: Props<"OrderSummary">) {
  return (
    <defaultEventTheme.OrderSummary
      {...props}
      purchaseButton={() => props.purchaseButton({ className: "b-action" })}
    />
  );
}

export default {
  PageLayout,
  Hero,
  FactsPanel,
  TicketingLayout,
  TicketCard,
  OrderSummary,
} satisfies EventTheme;
