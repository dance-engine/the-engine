"use client";

import { useRef, useState, type ComponentProps } from "react";
import { format } from "date-fns";
import type { EventTheme, EventThemeComponents } from "..";
import { defaultEventTheme } from "../default";
import { useStickyTop } from "../useStickyTop";
import "./atelier.css";

type Props<K extends keyof EventThemeComponents> = ComponentProps<
  EventThemeComponents[K]
>;

function Flourish() {
  return (
    <svg viewBox="0 0 170 52" aria-hidden="true" className="at-flourish">
      <path
        fill="none"
        stroke="currentColor"
        strokeWidth="1.2"
        d="M2 41C38 45 79 1 101 10C121 19 70 59 61 39C53 21 125 11 167 29M30 48C73 46 108 4 140 4"
      />
    </svg>
  );
}

function PageLayout({
  hero,
  facts,
  gallery,
  booking,
  description,
  venue,
}: Props<"PageLayout">) {
  return (
    <div className="de-atelier">
      <header className="at-opening">
        {hero}
        {facts}
      </header>
      <div className="at-body">{booking}</div>
      {gallery}
      {(description || venue) && (
        <div className="at-details">
          {description}
          {venue}
        </div>
      )}
      <div aria-hidden="true" className="at-finale">
        <Flourish />
        <em>Dance</em>
        <Flourish />
      </div>
    </div>
  );
}

// The three crops share the same focal point and scale. Only the middle crop remains on phones.
function Hero({
  title,
  organisationName,
  bannerImage,
  heroLogo,
}: Props<"Hero">) {
  const [failed, setFailed] = useState("");
  const photo = bannerImage && failed !== bannerImage;
  const logo = heroLogo && /^https:\/\//.test(heroLogo);
  return (
    <>
      <div className="at-heading">
        <p>{organisationName}</p>
        <h1>
          <Flourish />
          <em>{title}</em>
          <Flourish />
        </h1>
      </div>
      <div className="at-arches" aria-hidden="true">
        {["left", "middle", "right"].map((position) => (
          <div key={position} className={`at-arch at-${position}`}>
            {photo ? (
              <img
                src={bannerImage}
                alt=""
                onError={() => setFailed(bannerImage)}
              />
            ) : position === "middle" && logo ? (
              <img className="at-mark" src={heroLogo} alt="" />
            ) : (
              <span>
                {position === "middle" ? title.trim().charAt(0) : <Flourish />}
              </span>
            )}
          </div>
        ))}
      </div>
      {photo && logo && (
        <div className="at-signature">
          <img src={heroLogo} alt={organisationName} />
        </div>
      )}
    </>
  );
}

function FactsPanel({
  showEndDate,
  startDate,
  endDate,
  start,
  timeRange,
  location,
  showBookingCta = true,
  bookingTargetId = "ticket-options",
  highlightedPassLabel,
  showWaitlistCta,
}: Props<"FactsPanel">) {
  return (
    <div className="at-facts">
      <div>
        <small>When</small>
        {showEndDate && startDate && endDate ? (
          <>
            <p>{format(startDate, "EEE d MMM yyyy, h:mm a")}</p>
            <p>to {format(endDate, "EEE d MMM yyyy, h:mm a")}</p>
          </>
        ) : (
          <>
            <p>{start}</p>
            <p>{timeRange}</p>
          </>
        )}
      </div>
      <div>
        <small>Where</small>
        <p>{location?.name || "Venue TBC"}</p>
        {location?.address && <p>{location.address}</p>}
      </div>
      {showBookingCta ? (
        <a className="at-action" href={`#${bookingTargetId}`}>
          {highlightedPassLabel} <span aria-hidden>↓</span>
        </a>
      ) : showWaitlistCta ? (
        <a className="at-action" href="/join">
          Join waitlist →
        </a>
      ) : null}
    </div>
  );
}

function TicketCard({
  title,
  description,
  price,
  originalPrice,
  priceName,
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
    <article className="at-ticket" data-selected={selected}>
      <small>
        {highlighted && <span aria-hidden>✦ </span>}
        {priceName}
      </small>
      <h4>{title}</h4>
      {description && <p>{description}</p>}
      {includes?.length ? (
        <details>
          <summary>
            What's included <span>{includes.length}</span>
          </summary>
          <ul>
            {includes.map((name, i) => (
              <li key={i}>{name}</li>
            ))}
          </ul>
        </details>
      ) : null}
      <div className="at-bottom">
        {discountLabel && <p>{discountLabel}</p>}
        <div className="at-tray">
          <span>
            {originalPrice && <s>{originalPrice}</s>} {price}
          </span>
          <button
            type="button"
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
      </div>
    </article>
  );
}

function TicketingLayout({
  passes,
  singles,
  pricingTable,
  checkout,
  passOnly,
  tier,
  bundleFallbackAsCards,
}: Props<"TicketingLayout">) {
  const side = useRef<HTMLDivElement>(null);
  const top = useStickyTop(side);
  return (
    <section id="ticket-options" className="at-book">
      <div className="at-intro">
        <h2>{passes.length ? "Choose your pass" : "Tickets"}</h2>
        <div>
          {tier}
          <a href="#checkout">View order ↓</a>
        </div>
      </div>
      <div className={passOnly ? "at-columns" : undefined}>
        <div>
          {passes.length > 0 && (
            <div className="at-list">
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
                    <p className="at-saving">
                      Save {saving} compared with buying separately
                    </p>
                  )}
                </div>
              ))}
            </div>
          )}
          {!pricingTable && singles.length > 0 && (
            <>
              {!bundleFallbackAsCards && <h3>Individual tickets</h3>}
              <div className="at-list">{singles}</div>
            </>
          )}
        </div>
        <div
          className="at-side"
          ref={side}
          style={passOnly ? { top } : undefined}
        >
          {pricingTable && (
            <div className="at-grid">
              <h3>{passes.length ? "Pass selector" : "Sessions"}</h3>
              <p>
                {passes.length
                  ? "Select sessions to find your best pass. Hover over a pass to see what it includes."
                  : "Select the sessions you’d like to attend."}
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
      purchaseButton={() => props.purchaseButton({ className: "at-action" })}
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
