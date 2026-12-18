"use client";

import { useState, type ComponentProps } from "react";
import { format } from "date-fns";
import { cellId, arrangeItems } from "../../../pricingTable/pricingTable";
import { formatPounds } from "../../lib/eventPricing";
import MediaFilmStrip from "../../MediaFilmStrip";
import { defaultEventTheme } from "../default";
import type { EventTheme, EventThemeComponents } from "..";
import "./fieldnote.css";

type Props<K extends keyof EventThemeComponents> = ComponentProps<
  EventThemeComponents[K]
>;

function Orbit() {
  return (
    <svg className="fn-orbit" viewBox="-102 -102 204 204" aria-hidden="true">
      <g stroke="currentColor" fill="none" strokeWidth=".86">
        {Array.from({ length: 40 }, (_, i) => (
          <ellipse
            key={i}
            cy="-34"
            rx="29"
            ry="62"
            transform={`rotate(${i * 9})`}
          />
        ))}
      </g>
      <circle r="6" fill="currentColor" />
    </svg>
  );
}

function PageLayout({
  hero,
  facts,
  booking,
  description,
  venue,
  gallery,
}: Props<"PageLayout">) {
  return (
    <div className="fieldnote">
      <div className="fn-sheet" id="overview">
        <div className="fn-opening">
          {hero}
          <nav aria-label="Event index">
            <a href="#overview">Overview</a>
            {description && <a href="#information">Event notes</a>}
            {venue && <a href="#location">Venue</a>}
            {gallery && <a href="#photos">Photographs</a>}
          </nav>
          {facts}
        </div>
        {booking}
        {description && (
          <section className="fn-split" id="information">
            <h2>Event notes</h2>
            {description}
          </section>
        )}
        {venue && (
          <section className="fn-split" id="location">
            <h2>Venue</h2>
            {venue}
          </section>
        )}
        {gallery}
        <footer className="fn-end">
          <Orbit />
          <a href="#overview">Back to top ↑</a>
        </footer>
      </div>
    </div>
  );
}

function Hero({
  title,
  organisationName,
  heroLogo,
  bannerImage,
}: Props<"Hero">) {
  return (
    <>
      <div className="fn-mark">
        {heroLogo && heroLogo.startsWith("https://") ? (
          <img alt={organisationName} src={heroLogo} />
        ) : (
          <span>{organisationName}</span>
        )}
        <Orbit />
      </div>
      <header>
        <span className="fn-label">{organisationName} / Event guide</span>
        <h1>{title}</h1>
      </header>
      {bannerImage && (
        <div className="fn-print">
          <img src={bannerImage} alt="" loading="lazy" />
        </div>
      )}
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
  showWaitlistCta,
  bookingTargetId = "ticket-options",
  highlightedPassLabel,
}: Props<"FactsPanel">) {
  return (
    <div className="fn-facts">
      <div>
        {showBookingCta ? (
          <a className="fn-pill" href={`#${bookingTargetId}`}>
            {highlightedPassLabel} <span>↘</span>
          </a>
        ) : (
          showWaitlistCta && (
            <a href="/join" className="fn-pill">
              Join waitlist →
            </a>
          )
        )}
      </div>
      <dl>
        <div>
          <dt>
            <span aria-hidden>01</span>
            <span className="sr-only">Date</span>
          </dt>
          <dd>{start}</dd>
        </div>
        <div>
          <dt>
            <span aria-hidden>02</span>
            <span className="sr-only">Time</span>
          </dt>
          <dd>
            {showEndDate && startDate && endDate
              ? `${format(startDate, "h:mm a")} – ${format(endDate, "EEE d MMM yyyy, h:mm a")}`
              : timeRange}
          </dd>
        </div>
        <div>
          <dt>
            <span aria-hidden>03</span>
            <span className="sr-only">Venue</span>
          </dt>
          <dd>
            {location?.name || "Venue TBC"}
            <small>{location?.address}</small>
          </dd>
        </div>
      </dl>
    </div>
  );
}

function TicketingLayout({
  passes,
  singles,
  pricingTable,
  checkout,
  tier,
}: Props<"TicketingLayout">) {
  const [bySession, setBySession] = useState(false);
  const sessions = Boolean(pricingTable) && (bySession || !passes.length);
  return (
    <div className="fn-book" id="ticket-options">
      <section className="fn-picker">
        <div className="fn-tools">
          <h2>Tickets</h2>
          {tier}
          <a className="fn-order-link" href="#checkout">
            View order ↘
          </a>
        </div>
        {pricingTable && passes.length > 0 && (
          <div className="fn-switch">
            <button
              type="button"
              aria-pressed={!sessions}
              onClick={() => setBySession(false)}
            >
              Choose a pass
            </button>
            <button
              type="button"
              aria-pressed={sessions}
              onClick={() => setBySession(true)}
            >
              Build by session
            </button>
          </div>
        )}
        {sessions ? (
          pricingTable
        ) : (
          <>
            {passes.map(({ id, card, saving }, i) => (
              <div className="fn-entry" key={id}>
                <span className="fn-index">
                  {String(i + 1).padStart(2, "0")}
                </span>
                <div>
                  {card}
                  {saving && (
                    <p className="fn-saving">
                      Save {saving} compared with buying separately
                    </p>
                  )}
                </div>
              </div>
            ))}
            {!pricingTable && singles.length > 0 && (
              <>
                {passes.length > 0 && <h3>Individual tickets</h3>}
                {singles}
              </>
            )}
          </>
        )}
      </section>
      {checkout}
    </div>
  );
}

function PricingTierSelector({
  pricingTier,
  onTogglePricingTier,
}: Props<"PricingTierSelector">) {
  return (
    <button
      type="button"
      aria-pressed={pricingTier === "student"}
      className="fn-tier"
      onClick={onTogglePricingTier}
    >
      Student pricing {pricingTier === "student" ? "✓" : "+"}
    </button>
  );
}

function TicketCard({
  title,
  price,
  priceName,
  description,
  includes,
  selected,
  included,
  includedLabel,
  disabled,
  originalPrice,
  discountLabel,
  highlighted,
  onClick,
  actionLabel,
}: Props<"TicketCard">) {
  return (
    <article className="fn-ticket" data-selected={selected}>
      <button
        type="button"
        aria-pressed={selected}
        disabled={disabled || (included && !selected)}
        onClick={onClick}
      >
        <span>
          {highlighted && "✦ "}
          {title}
          <small>
            {priceName}
            {discountLabel && ` · ${discountLabel}`}
          </small>
        </span>
        <span>
          {originalPrice && <s>{originalPrice}</s>} {price}
          <small>
            {selected
              ? "Remove"
              : included
                ? includedLabel || "Included"
                : disabled
                  ? "Sold out"
                  : actionLabel}
          </small>
        </span>
        <span className="fn-sign" aria-hidden="true">
          {selected ? "✓" : included ? "·" : disabled ? "–" : "+"}
        </span>
      </button>
      {description && <p>{description}</p>}
      {!!includes?.length && (
        <details>
          <summary>
            Includes {includes.length}{" "}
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

function Sessions({ items, table }: Props<"PricingCardGrid">) {
  const { cells, unplaced, misplaced } = arrangeItems(table, items);
  const [filter, setFilter] = useState("");
  const groups = (table.rows ?? [])
    .map((row) => ({
      label: row.title,
      key: row.key,
      entries: (table.columns ?? []).flatMap((col) =>
        (cells.get(cellId(col.key, row.key)) ?? []).map((item) => ({
          item,
          category: col.title,
        })),
      ),
    }))
    .filter((g) => g.entries.length);
  const extra = [...unplaced, ...misplaced];
  if (extra.length)
    groups.push({
      key: "_other",
      label: "Other sessions",
      entries: extra.map((item) => ({ item, category: "" })),
    });
  // Event schedules can span several weekends. Keep the organiser's labels and
  // distinguish repeated rows without inferring dates from the event start.
  const occurrences = new Map<string, number>();
  for (const group of groups) {
    occurrences.set(group.label, (occurrences.get(group.label) ?? 0) + 1);
  }
  const seen = new Map<string, number>();
  for (const group of groups) {
    if ((occurrences.get(group.label) ?? 0) < 2) continue;
    const index = (seen.get(group.label) ?? 0) + 1;
    seen.set(group.label, index);
    group.label = `${group.label} · ${index}`;
  }
  const current = groups.find((g) => g.key === filter);
  return (
    <div className="fn-sessions">
      <p>
        Choose the sessions you want. Your order updates with the best
        combination of passes and tickets.
      </p>
      <div className="fn-plot">
        <button
          type="button"
          aria-pressed={!current}
          onClick={() => setFilter("")}
        >
          All
        </button>
        {groups.map((g) => (
          <button
            type="button"
            key={g.key}
            aria-pressed={current === g}
            onClick={() => setFilter(g.key)}
          >
            {g.label}
            <span aria-hidden>
              {g.entries.map(({ item }) => (
                <i
                  key={item.ksuid}
                  data-state={
                    item.isRequested
                      ? "picked"
                      : item.isIncluded
                        ? "included"
                        : "open"
                  }
                />
              ))}
            </span>
          </button>
        ))}
      </div>
      <div className="fn-key">
        <span>● Selected</span>
        <span>◐ Included</span>
        <span>○ Unselected</span>
      </div>
      {(current ? [current] : groups).map((g) => (
        <section key={g.key}>
          <h3>{g.label}</h3>
          {g.entries.map(({ item, category }) => (
            <button
              key={item.ksuid}
              type="button"
              className="fn-session"
              aria-pressed={item.isRequested}
              disabled={!item.canToggle}
              onClick={item.onClick}
            >
              <span>
                <small>{category}</small>
                {item.name}
                <small>{item.description}</small>
                <small>
                  {item.hint} {item.note}
                </small>
              </span>
              <span>{item.status}</span>
            </button>
          ))}
        </section>
      ))}
    </div>
  );
}

function OrderSummary({
  lineItems,
  subtotal,
  total,
  savings,
  estimate,
  discountCode,
  discountApplies,
  pathname,
  purchaseButton,
}: Props<"OrderSummary">) {
  return (
    <aside id="checkout" className="fn-receipt">
      <h2>Your order</h2>
      {lineItems.length === 0 && <p>Select tickets to begin.</p>}
      {lineItems.map((item) => (
        <div className="fn-line" key={item.ksuid}>
          <span>
            {item.name}
            <small>
              {item.checkout_price_name === "Default"
                ? ""
                : item.checkout_price_name}
            </small>
          </span>
          <span>{item.price}</span>
        </div>
      ))}
      {savings > 0 && (
        <p>
          Bundle saving {formatPounds(savings)}
          {discountApplies && " before discount"}
        </p>
      )}
      {discountCode && (
        <>
          {discountApplies && estimate.kind === "saving" ? (
            <>
              <div className="fn-line">
                Subtotal <span>{subtotal}</span>
              </div>
              <div className="fn-line">
                {discountCode}
                {estimate.partial && " (eligible items)"}{" "}
                <span>−{formatPounds(estimate.saving)}</span>
              </div>
            </>
          ) : (
            <p>
              {discountCode} ·{" "}
              {estimate.kind === "minimum"
                ? `Minimum order ${formatPounds(estimate.minimumAmount)}`
                : estimate.kind === "invalid"
                  ? "Invalid code"
                  : estimate.kind === "notEligible"
                    ? "Not eligible for this selection"
                    : estimate.kind === "restricted"
                      ? "Applies to eligible items at checkout"
                      : "Applied at checkout"}
            </p>
          )}
          <a href={pathname + "#checkout"}>Use a different code</a>
        </>
      )}
      <div className="fn-line fn-total" aria-live="polite">
        Total <span>{total}</span>
      </div>
      {purchaseButton({ className: "fn-pill" })}
    </aside>
  );
}

function Description({ eventDescription }: Props<"Description">) {
  return (
    <div
      className="fn-copy"
      dangerouslySetInnerHTML={{ __html: eventDescription }}
    />
  );
}

function Gallery({ orgSlug, previousEventKsuid }: Props<"Gallery">) {
  return (
    <section id="photos">
      <h2>Previous edition</h2>
      <MediaFilmStrip
        orgSlug={orgSlug}
        previousEventKsuid={previousEventKsuid}
      />
      <a className="fn-pill" href={`/events/${previousEventKsuid}/media`}>
        All photographs →
      </a>
    </section>
  );
}

function ExternalTickets({ ticketsHref, label }: Props<"ExternalTickets">) {
  return (
    <div id="ticket-options" className="fn-split">
      <h2>Tickets</h2>
      <div>
        <a
          className="fn-pill"
          href={ticketsHref}
          target="_blank"
          rel="noopener noreferrer"
        >
          {label?.trim() || "Get tickets"} ↗
          <span className="sr-only">Opens in a new tab</span>
        </a>
      </div>
    </div>
  );
}

function Concluded({ eventKsuid }: Props<"Concluded">) {
  return (
    <div className="fn-split">
      <h2>Event concluded</h2>
      <div>
        <a className="fn-pill" href={`/events/${eventKsuid}/media`}>
          Event photographs →
        </a>
      </div>
    </div>
  );
}

export default {
  PageLayout,
  Hero,
  FactsPanel,
  TicketingLayout,
  TicketCard,
  PricingTierSelector,
  PricingCardGrid: Sessions,
  PricingDotGrid: Sessions,
  OrderSummary,
  Description,
  Gallery,
  ExternalTickets,
  Concluded,
  Venue: defaultEventTheme.Venue,
} satisfies EventTheme;
