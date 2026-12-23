"use client";

import useSWR from "swr";
import dynamic from "next/dynamic";
import NextLink from "next/link";
import type { CSSProperties } from "react";
import { format } from "date-fns";
import { Node, generateHTML, type JSONContent } from "@tiptap/core";
import { createEvent, EventModelType, getEventLink, getExternalDestination } from "@dance-engine/schemas/events";
import type { ItemType } from "@dance-engine/schemas/bundle";
import { isPassOnlyPricingTable } from "./lib/eventPricing";
import { OrganisationType } from "@dance-engine/schemas/organisation";
import { getEventTheme } from "./lib/organisationTheme";
import type { DiscountPreview } from "./lib/discount";
import {
  RICH_TEXT_ALLOWED_MARK_TYPES,
  RICH_TEXT_ALLOWED_NODE_TYPES,
  richTextRenderExtensions,
} from "../richText";
import EventHeroBanner from "./EventHeroBanner";
import EventFactsPanel from "./EventFactsPanel";
import EventTicketing from "./EventTicketing";
import EventExternalTickets from "./EventExternalTickets";
import MediaFilmStrip from "./MediaFilmStrip";
// import EventFooter from "./EventFooter";
import DevThemeDebug from "./DevThemeDebug";

const MapDisplay = dynamic(() => import("../Map"), {
  loading: () => (
    <p
      className="flex h-[320px] items-center justify-center text-sm"
      style={{ color: "var(--area-page-muted)" }}
    >
      Map loading
    </p>
  ),
  ssr: false,
});

const fetcher = (url: string) => fetch(url).then((res) => res.json());

const UnsupportedBlock = Node.create({
  name: "unsupportedBlock",
  group: "block",
  content: "inline*",
  addAttributes() {
    return {
      originalType: {
        default: null,
      },
    };
  },
  parseHTML() {
    return [{ tag: "div[data-unsupported-node]" }];
  },
  renderHTML({ HTMLAttributes }) {
    return [
      "div",
      {
        ...HTMLAttributes,
        "data-unsupported-node": "true",
      },
      0,
    ];
  },
});

type RichTextMark = {
  type?: unknown;
  attrs?: Record<string, unknown>;
};

type RichTextNodeRaw = {
  type?: unknown;
  text?: unknown;
  attrs?: Record<string, unknown>;
  marks?: RichTextMark[];
  content?: RichTextNodeRaw[];
};

const ALLOWED_NODE_TYPES: Set<string> = new Set(
  RICH_TEXT_ALLOWED_NODE_TYPES as readonly string[],
);
const ALLOWED_MARK_TYPES: Set<string> = new Set(
  RICH_TEXT_ALLOWED_MARK_TYPES as readonly string[],
);
const INLINE_PARENT_TYPES = new Set(["paragraph", "heading"]);

const extractPlainText = (node: RichTextNodeRaw): string => {
  const fragments: string[] = [];

  if (typeof node.text === "string") {
    fragments.push(node.text);
  }

  if (Array.isArray(node.content)) {
    for (const child of node.content) {
      const childText = extractPlainText(child);
      if (childText) {
        fragments.push(childText);
      }
    }
  }

  return fragments.join(" ").trim();
};

const sanitizeLinkAttrs = (attrs?: Record<string, unknown>) => {
  if (!attrs) {
    return undefined;
  }

  const href = typeof attrs.href === "string" ? attrs.href : undefined;
  if (!href) {
    return undefined;
  }

  return {
    href,
    target: typeof attrs.target === "string" ? attrs.target : null,
    rel: typeof attrs.rel === "string" ? attrs.rel : null,
    class: typeof attrs.class === "string" ? attrs.class : null,
  };
};

const sanitizeMarks = (marks?: RichTextMark[]) => {
  if (!Array.isArray(marks)) {
    return undefined;
  }

  const sanitized = marks
    .map((mark) => {
      const markType = typeof mark?.type === "string" ? mark.type : undefined;
      if (!markType || !ALLOWED_MARK_TYPES.has(markType)) {
        return null;
      }

      if (markType === "link") {
        return {
          type: markType,
          attrs: sanitizeLinkAttrs(mark.attrs),
        };
      }

      return { type: markType };
    })
    .filter(Boolean);

  return sanitized.length > 0
    ? (sanitized as Array<{ type: string; attrs?: Record<string, unknown> }> )
    : undefined;
};

const sanitizeNode = (node: RichTextNodeRaw, parentType?: string): JSONContent[] => {
  const nodeType = typeof node?.type === "string" ? node.type : undefined;
  const sanitizedContent = Array.isArray(node?.content)
    ? node.content.flatMap((child) => sanitizeNode(child, nodeType))
    : undefined;

  if (!nodeType || !ALLOWED_NODE_TYPES.has(nodeType)) {
    const fallbackText = extractPlainText(node);

    if (parentType && INLINE_PARENT_TYPES.has(parentType)) {
      return fallbackText ? [{ type: "text", text: fallbackText }] : [];
    }

    if (fallbackText) {
      return [
        {
          type: "unsupportedBlock",
          attrs: { originalType: nodeType || "unknown" },
          content: [{ type: "text", text: fallbackText }],
        },
      ];
    }

    return sanitizedContent || [];
  }

  if (nodeType === "text") {
    const text = typeof node.text === "string" ? node.text : "";
    if (!text) {
      return [];
    }

    return [
      {
        type: "text",
        text,
        marks: sanitizeMarks(node.marks),
      },
    ];
  }

  const sanitizedNode: JSONContent = {
    type: nodeType,
  };

  if (nodeType === "heading") {
    const level =
      typeof node.attrs?.level === "number" && node.attrs.level >= 1 && node.attrs.level <= 6
        ? node.attrs.level
        : 2;
    sanitizedNode.attrs = { level };
  }

  if (sanitizedContent && sanitizedContent.length > 0) {
    sanitizedNode.content = sanitizedContent;
  }

  if (nodeType === "doc" && !sanitizedNode.content?.length) {
    sanitizedNode.content = [{ type: "paragraph", content: [] }];
  }

  return [sanitizedNode];
};

const safeGenerateEventDescriptionHtml = (description?: string) => {
  if (!description) {
    return "";
  }

  try {
    const parsed = JSON.parse(description) as RichTextNodeRaw;
    const [rootNode] = sanitizeNode(parsed);
    const sanitizedDoc: JSONContent =
      rootNode?.type === "doc" ? rootNode : { type: "doc", content: [] };

    return generateHTML(sanitizedDoc, [...richTextRenderExtensions, UnsupportedBlock]);
  } catch {
    return "";
  }
};

const getHighlightBundleLabel = (event: EventModelType) => {
  const highlightBundleKsuid =
    typeof event.meta?.highlight_bundle_ksuid === "string"
      ? event.meta.highlight_bundle_ksuid
      : undefined;

  return (
    event.bundles?.find((bundle) => bundle.ksuid === highlightBundleKsuid)
      ?.name || "Tickets"
  );
};

const getDirectionsHref = (event: EventModelType) => {
  const destination =
    typeof event.location?.lat === "number" &&
    typeof event.location?.lng === "number"
      ? `${event.location.lat},${event.location.lng}`
      : event.location?.address || event.location?.name;

  if (!destination) {
    return undefined;
  }

  const encodedDestination = encodeURIComponent(destination);

  if (
    typeof navigator !== "undefined" &&
    /iPad|iPhone|iPod|Macintosh/i.test(navigator.userAgent)
  ) {
    return `https://maps.apple.com/?daddr=${encodedDestination}`;
  }

  return `https://www.google.com/maps/dir/?api=1&destination=${encodedDestination}`;
};

const parseEventDate = (value?: string): Date | undefined => {
  if (!value) {
    return undefined;
  }

  if (value.startsWith("1900-01-01")) {
    return undefined;
  }

  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? undefined : parsed;
};

const isTbcDateValue = (value?: string): boolean =>
  typeof value === "string" && value.startsWith("1900-01-01");

export default function Event({
  org,
  eventKsuid,
  preview = false,
  discountCode,
  discount,
}: {
  org: OrganisationType;
  eventKsuid: string;
  /** Also load the event while it is still a draft (the page was opened with ?preview). */
  preview?: boolean;
  /** Promotion code from the page URL (?code=). The URL is the source of truth:
   * no param means no code, a new param replaces the old one. */
  discountCode?: string;
  /** Stripe's details for discountCode, used to show the saving. */
  discount?: DiscountPreview;
}) {
  const eventApiUrl = `${process.env.NEXT_PUBLIC_DANCE_ENGINE_API}/public/${org.organisation}/events/${eventKsuid}${preview ? "?preview" : ""}`;
  const {
    data: eventData,
    isLoading,
    error,
  } = useSWR(
    eventApiUrl,
    fetcher,
  );

  if (isLoading || !eventKsuid) {
    return (
      <p
        className="px-4 py-16 text-sm"
        style={{ color: "var(--area-page-muted)" }}
      >
        Loading...
      </p>
    );
  }

  if (error) {
    return (
      <p
        className="px-4 py-16 text-sm"
        style={{ color: "var(--area-page-muted)" }}
      >
        Unable to load this event right now.
      </p>
    );
  }

  if (eventData?.events && eventData.events.length > 1) {
    return (
      <p
        className="px-4 py-16 text-sm"
        style={{ color: "var(--area-page-muted)" }}
      >
        Multiple events matched this URL.
      </p>
    );
  }

  if (!eventData?.event) {
    return (
      <div className="px-4 py-16" style={{ color: "var(--area-page-text)" }}>
        <h1 className="text-xl font-semibold">Event Missing?</h1>
        <p
          className="mt-3 text-sm"
          style={{ color: "var(--area-page-muted)" }}
        >
          No event was found for this URL. Try the{" "}
          <NextLink className="underline cursor-pointer" href="/">
            main site
          </NextLink>{" "}
          to find the current link.
        </p>
      </div>
    );
  }

  const event = createEvent(eventData.event);
  const organisationTheme = getEventTheme(org, event.theme);
  const isDateTbc = isTbcDateValue(event.starts_at);
  const startDate = parseEventDate(event.starts_at);
  const endDate = parseEventDate(event.ends_at);
  const highlightPassLabel = getHighlightBundleLabel(event);
  const directionsHref = getDirectionsHref(event);
  const eventDescription = safeGenerateEventDescriptionHtml(event.description);
  const debugEventState = process.env.NEXT_PUBLIC_EVENT_DEBUG === "true";
  const previousEventKsuid =
    typeof event.previous_event_ksuid === "string" && event.previous_event_ksuid.trim().length > 0
      ? event.previous_event_ksuid
      : undefined;
  const now = new Date();

  // If event has passed, show archive view.
  // Some payloads can contain timezone-less timestamps, which can parse differently
  // across environments and make ends_at appear earlier than starts_at.
  // Fail open for inconsistent ranges to avoid false "Event Concluded" states.
  const hasInconsistentDateRange =
    Boolean(startDate) && Boolean(endDate) && Boolean(endDate && startDate && endDate < startDate);
  const effectiveEndDate = hasInconsistentDateRange ? undefined : endDate;
  const hasEventPassed = isDateTbc ? false : effectiveEndDate ? effectiveEndDate <= now : false;
  const hasTicketItems = Object.values(event.items || {}).some((item) => Boolean(item));
  // "External Sales Platform" events: tickets are bought on another site, not through our checkout.
  const externalTicketsHref = getEventLink(event).ticketsHref;
  const isFutureEvent = isDateTbc ? false : startDate ? startDate > now : false;
  const canBook = !isDateTbc && (hasTicketItems || Boolean(externalTicketsHref)) && !hasEventPassed;
  const showWaitlistCta = !externalTicketsHref && (isDateTbc || (!hasTicketItems && isFutureEvent));
  // const hasEventPassed = false;

  if (debugEventState && typeof window !== "undefined") {
    console.log("Event Debug:", {
      orgSlug: org.organisation,
      eventApiUrl,
      eventKsuid,
      eventName: event.name,
      starts_at_raw: event.starts_at,
      ends_at_raw: event.ends_at,
      startDate: startDate?.toISOString(),
      endDate: endDate?.toISOString(),
      hasInconsistentDateRange,
      effectiveEndDate: effectiveEndDate?.toISOString(),
      now: now.toISOString(),
      hasEventPassed,
    });
  }
  
  // Passes beside a dot grid (see EventTicketOptionsSection) need a little more room than the usual page.
  const wideLayout = isPassOnlyPricingTable(
    event.pricing_table,
    Object.values(event.items || {}).filter((item): item is ItemType => Boolean(item)),
  );

  return (
    <div
      className="w-full"
      id="event-page"
      style={{ "--event-page-width": wideLayout ? "88rem" : "80rem" } as CSSProperties}
    >
      {/* <div>{JSON.stringify(event, null, 2)}</div> */}
      <style data-theme-preview-event={organisationTheme.previewEventTheme} dangerouslySetInnerHTML={{ __html: organisationTheme.cssText }} />
      <div
        className="min-h-screen"
        style={{
          backgroundColor: "var(--area-page)",
          color: "var(--area-page-text)",
        }}
      >
        {process.env.NODE_ENV === "development" ? (
          <DevThemeDebug theme={organisationTheme} />
        ) : null}
        <EventHeroBanner event={event} org={org} theme={organisationTheme} />
        <EventFactsPanel
          event={event}
          highlightedPassLabel={highlightPassLabel}
          showBookingCta={canBook}
          bookingTargetId="ticket-options"
          showWaitlistCta={showWaitlistCta}
        />

        {previousEventKsuid ? (
          <div className="mt-10 w-full p-0 ">
            <div className=" inset-0 z-10 opacity-50 mx-auto max-w-[var(--event-page-width,80rem)]">
              <h2 className=" inline text-lg font-bold z-40 bg-(--area-section-alt) text-(--area-section-alt-text) rounded px-4 pt-2 pb-4">Our last event</h2>
            </div>

            <MediaFilmStrip
              orgSlug={org.organisation}
              previousEventKsuid={previousEventKsuid}
            />
            <div className="py-0 -z-10 opacity-50 mx-auto max-w-[var(--event-page-width,80rem)]">
              <NextLink
                href={`/events/${previousEventKsuid}/media`}
                className="inline-block text-lg font-bold z-40 bg-(--area-section-alt) text-(--area-section-alt-text) rounded-b px-4 py-2 m-0"
              >
                View all previous event photos
              </NextLink>
            </div>
          </div>
        ) : null}

        <main className="mx-auto mt-10 w-full max-w-[var(--event-page-width,80rem)] px-4 pb-16 sm:px-6 lg:px-8">
          {hasEventPassed ? (
            <div className="w-full max-w-4xl px-4 py-12 mx-auto">
              <div
                className="text-center rounded-xl"
                style={{
                  background: "var(--area-section-main)",
                  color: "var(--area-section-main-text)",
                  padding: "2.5rem 2rem"
                }}
              >
                <h1 className="text-4xl font-bold mb-4">
                  Event Concluded
                </h1>
                <p className="text-lg mb-8" style={{ color: "var(--area-section-main-muted)" }}>
                  This event has already taken place. Check out photos from the event below.
                </p>
                <NextLink
                  href={`/events/${eventKsuid}/media`}
                  className="inline-block px-8 py-3 font-semibold rounded-lg transition-colors mb-12"
                  style={{
                    background: "var(--brand-primary)",
                    color: "var(--brand-primary-text)",
                  }}
                >
                  View Event Photos
                </NextLink>
              </div>
            </div>
          ) : (
            <>
              {externalTicketsHref ? (
                <EventExternalTickets
                  ticketsHref={externalTicketsHref}
                  destination={getExternalDestination(event)}
                  label={event.external_cta_label}
                />
              ) : (
                <EventTicketing
                  event={event}
                  eventKsuid={eventKsuid}
                  org={org}
                  hasTicketItems={hasTicketItems}
                  isFutureEvent={isFutureEvent}
                  salesDisabled={preview}
                  discountCode={discountCode}
                  discount={discount}
                />
              )}
              <section className="mt-8 grid gap-8 lg:grid-cols-[1.05fr_0.95fr]">
                <div
                  className="p-6"
                  style={{ color: "var(--area-page-text)" }}
                >
                  <p
                    className="text-xs font-semibold uppercase tracking-[0.28em]"
                    style={{ color: "var(--area-page-muted)" }}
                  >
                    About this event
                  </p>
                  <h2 className="mt-2 text-3xl font-black tracking-tight">
                    What you&apos;re booking
                  </h2>
                  <div
                    className="prose mt-6 max-w-none prose-headings:font-black prose-li:mb-0 [&_li_p]:my-1 [&_mark]:bg-[var(--brand-accent)] [&_mark]:text-[var(--brand-accent-text)]"
                    style={
                      {
                        color: "var(--area-page-text)",
                        "--tw-prose-body": "var(--area-page-text)",
                        "--tw-prose-headings": "var(--area-page-text)",
                        "--tw-prose-links": "var(--brand-primary-on-page)",
                        "--tw-prose-bold": "var(--area-page-text)",
                        "--tw-prose-bullets": "var(--brand-accent-on-page)",
                        "--tw-prose-counters": "var(--area-page-muted)",
                      } as CSSProperties
                    }
                    dangerouslySetInnerHTML={{ __html: eventDescription }}
                  />
                  <div className="mt-8 px-5 py-4">
                    <p
                      className="text-xs font-semibold uppercase tracking-[0.24em]"
                      style={{ color: "var(--area-page-muted)" }}
                    >
                      Schedule
                    </p>
                    <p className="mt-2 text-lg font-semibold">
                      {isDateTbc
                        ? "TBC"
                        : startDate
                        ? format(startDate, "EEEE d MMMM yyyy, h:mmaaa")
                        : "Date TBC"}
                    </p>
                    {isDateTbc ? (
                      <p
                        className="text-sm"
                        style={{ color: "var(--area-page-muted)" }}
                      >
                        Ends TBC
                      </p>
                    ) : endDate ? (
                      <p
                        className="text-sm"
                        style={{ color: "var(--area-page-muted)" }}
                      >
                        Ends {format(endDate, "h:mmaaa")}
                      </p>
                    ) : null}
                  </div>
                </div>

                <div
                  className="p-3"
                  style={{ color: "var(--area-page-text)" }}
                >
                  <div className="px-3 pb-5">
                    <p
                      className="text-xs font-semibold uppercase tracking-[0.24em]"
                      style={{ color: "var(--area-page-muted)" }}
                    >
                      Venue
                    </p>
                    <p className="mt-2 text-2xl font-black tracking-tight">
                      {event.location?.name || "Venue TBC"}
                    </p>
                    {event.location?.address ? (
                      <p
                        className="mt-2 whitespace-pre-line text-sm leading-6"
                        style={{ color: "var(--area-page-muted)" }}
                      >
                        {event.location.address}
                      </p>
                    ) : null}
                  </div>

                  {typeof event.location?.lat === "number" &&
                  typeof event.location?.lng === "number" ? (
                    process.env.NODE_ENV === "development" ? (
                      <div
                        className="flex h-[320px] w-full items-center justify-center rounded-md border text-sm font-medium"
                        style={{
                          background: "#fff",
                          borderColor: "var(--area-page-muted)",
                          color: "var(--area-page-muted)",
                        }}
                      >
                        Map Placeholder (lat: {event.location.lat}, lng: {event.location.lng})
                      </div>
                    ) : (
                      <MapDisplay lat={event.location.lat} lng={event.location.lng} />
                    )
                  ) : (
                    <div
                      className="flex h-[320px] items-center justify-center text-sm"
                      style={{ color: "var(--area-page-muted)" }}
                    >
                      Venue map unavailable
                    </div>
                  )}

                  <div className="px-3 pt-5">
                    {directionsHref ? (
                      <a
                        href={directionsHref}
                        target="_blank"
                        rel="noreferrer"
                        className="cursor-pointer text-sm font-semibold underline underline-offset-4"
                        style={{ color: "var(--brand-primary-on-page)" }}
                      >
                        Get directions
                      </a>
                    ) : (
                      <p
                        className="text-sm"
                        style={{ color: "var(--area-page-muted)" }}
                      >
                        Directions will appear once a venue location is available.
                      </p>
                    )}
                  </div>
                </div>
              </section>
            </>
          )}
        </main>

        {/* <EventFooter org={org} theme={organisationTheme} /> */}
      </div>
    </div>
  );
}
