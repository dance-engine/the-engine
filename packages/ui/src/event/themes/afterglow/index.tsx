"use client";

import { useRef, type ComponentProps } from "react";
import { format } from "date-fns";
import type { EventTheme, EventThemeComponents } from "..";
import { defaultEventTheme } from "../default";
import { useStickyTop } from "../useStickyTop";
import "./afterglow.css";

type Props<K extends keyof EventThemeComponents> = ComponentProps<
  EventThemeComponents[K]
>;

function PageLayout({
  hero,
  facts,
  booking,
  description,
  venue,
  gallery,
}: Props<"PageLayout">) {
  return (
    <div className="afterglow">
      <header className="ag-invite">
        {hero}
        {facts}
      </header>
      <div className="ag-body">{booking}</div>
      {gallery}
      {(description || venue) && (
        <section className="ag-info">
          {description}
          {venue}
        </section>
      )}
    </div>
  );
}

function Hero({
  title,
  organisationName,
  heroLogo,
  bannerImage,
}: Props<"Hero">) {
  const logo = heroLogo?.startsWith("https://") && heroLogo;
  const longest = title
    .split(/\s+/)
    .reduce((max, w) => Math.max(max, w.length), 7);
  return (
    <>
      <div className="ag-host">✨ &nbsp; {organisationName} invites you</div>
      <div className="ag-title">
        <h1
          style={{
            fontSize: `clamp(2.5rem, ${Math.min(title.length > 32 ? 12 : 23, 157 / longest)}cqi, 7rem)`,
          }}
        >
          {title}
        </h1>
      </div>
      <div className="ag-stack">
        <div className="ag-print">
          {bannerImage ? (
            <img src={bannerImage} alt="" />
          ) : (
            <div className="ag-fallback" aria-hidden>
              🪩
            </div>
          )}
          {logo && (
            <img className="ag-logo" src={logo} alt={organisationName} />
          )}
        </div>
        <span aria-hidden className="ag-reactions">
          🔥 🪩 💖
        </span>
        <span aria-hidden className="ag-stars">
          ✦<sup>✦</sup>
        </span>
      </div>
    </>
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
    <div className="ag-facts">
      <div>
        <span aria-hidden>🗓️</span>
        <div>
          <strong>{start}</strong>
          <p>
            {showEndDate && startDate && endDate
              ? `${format(startDate, "h:mm a")} – ${format(endDate, "EEE d MMM yyyy, h:mm a")}`
              : timeRange}
          </p>
        </div>
      </div>
      <div>
        <span aria-hidden>📍</span>
        <div>
          <strong>{location?.name || "Venue TBC"}</strong>
          <p>{location?.address}</p>
        </div>
      </div>
      {showBookingCta ? (
        <a className="ag-button" href={`#${bookingTargetId}`}>
          {highlightedPassLabel === "Tickets"
            ? "Get tickets"
            : highlightedPassLabel}{" "}
          ↘
        </a>
      ) : (
        showWaitlistCta && (
          <a className="ag-button" href="/join">
            Join the waitlist →
          </a>
        )
      )}
    </div>
  );
}

function TicketingLayout({
  tier,
  passes,
  singles,
  pricingTable,
  checkout,
  bundleFallbackAsCards,
}: Props<"TicketingLayout">) {
  const receipt = useRef<HTMLDivElement>(null);
  const top = useStickyTop(receipt);
  return (
    <section id="ticket-options" className="ag-book">
      <div className="ag-head">
        <h2>{passes.length ? "Pick your pass" : "Tickets"} 🎟️</h2>
        {tier}
        <a href="#checkout">Your order ↓</a>
      </div>
      <div className="ag-counter">
        <div>
          {passes.map(({ id, card, saving, preview }) => (
            <div
              className="ag-pass"
              key={id}
              onMouseEnter={() => preview(true)}
              onMouseLeave={() => preview(false)}
              onFocus={() => preview(true)}
              onBlur={() => preview(false)}
            >
              {card}
              {saving && <p>Save {saving} with this pass</p>}
            </div>
          ))}
          {pricingTable ? (
            <div className="ag-grid">
              {passes.length > 0 && (
                <>
                  <h3>Build your own</h3>
                  <p>
                    Choose your sessions and we’ll find the best pass for you.
                  </p>
                </>
              )}
              {pricingTable}
            </div>
          ) : (
            <>
              {!bundleFallbackAsCards && singles.length > 0 && (
                <h3>Single tickets</h3>
              )}
              {singles}
            </>
          )}
        </div>
        <div ref={receipt} style={{ top }} className="ag-receipt">
          {checkout}
        </div>
      </div>
    </section>
  );
}

function TicketCard({
  title,
  description,
  price,
  priceName,
  originalPrice,
  discountLabel,
  selected,
  included,
  includedLabel,
  disabled,
  actionLabel,
  onClick,
  highlighted,
  includes,
}: Props<"TicketCard">) {
  return (
    <article className="ag-ticket" data-picked={selected}>
      <div>
        <h4>
          {highlighted && "⭐ "}
          {title}
        </h4>
        {description && <p>{description}</p>}
        {!!includes?.length && (
          <details>
            <summary>What’s included ({includes.length})</summary>
            <ul>
              {includes.map((name, i) => (
                <li key={i}>{name}</li>
              ))}
            </ul>
          </details>
        )}
      </div>
      <div className="ag-stub">
        <small>{priceName}</small>
        <strong>
          {originalPrice && <s>{originalPrice}</s>} {price}
        </strong>
        {discountLabel && <small>{discountLabel}</small>}
        <button
          type="button"
          className="ag-button"
          aria-pressed={selected}
          disabled={disabled || (included && !selected)}
          onClick={onClick}
        >
          {selected
            ? "✓ Selected"
            : included
              ? includedLabel || "Included"
              : disabled
                ? "Sold out"
                : actionLabel}
          <span className="sr-only"> {title}</span>
        </button>
      </div>
    </article>
  );
}

function OrderSummary(props: Props<"OrderSummary">) {
  return (
    <defaultEventTheme.OrderSummary
      {...props}
      compact
      purchaseButton={() => props.purchaseButton({ className: "ag-button" })}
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
