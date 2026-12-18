import type { CSSProperties, ReactNode } from "react";
import type { EventModelType } from "@dance-engine/schemas/events";
import NextLink from "next/link";
import dynamic from "next/dynamic";
import { format } from "date-fns";
import MediaFilmStrip from "../../MediaFilmStrip";

const MapDisplay = dynamic(() => import("../../../Map"), {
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

type Slots = Record<
  "hero" | "facts" | "gallery" | "booking" | "description" | "venue",
  ReactNode
>;

export function PageLayout({
  hero,
  facts,
  gallery,
  booking,
  description,
  venue,
}: Slots) {
  return (
    <>
      {hero}
      {facts}
      {gallery}
      <div className="mx-auto mt-10 w-full max-w-[var(--event-page-width,80rem)] px-4 pb-16 sm:px-6 lg:px-8">
        {booking}
        {description || venue ? (
          <section className="mt-8 grid gap-8 lg:grid-cols-[1.05fr_0.95fr]">
            {description}
            {venue}
          </section>
        ) : null}
      </div>
    </>
  );
}

export function Gallery({
  orgSlug,
  previousEventKsuid,
}: {
  orgSlug: string;
  previousEventKsuid: string;
}) {
  return (
    <div className="mt-10 w-full p-0 ">
      <div className=" inset-0 z-10 opacity-50 mx-auto max-w-[var(--event-page-width,80rem)]">
        <h2 className=" inline text-lg font-bold z-40 bg-(--area-section-alt) text-(--area-section-alt-text) rounded px-4 pt-2 pb-4">
          Our last event
        </h2>
      </div>

      <MediaFilmStrip
        orgSlug={orgSlug}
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
  );
}

export function Concluded({ eventKsuid }: { eventKsuid: string }) {
  return (
    <div className="w-full max-w-4xl px-4 py-12 mx-auto">
      <div
        className="text-center rounded-xl"
        style={{
          background: "var(--area-section-main)",
          color: "var(--area-section-main-text)",
          padding: "2.5rem 2rem",
        }}
      >
        <h1 className="text-4xl font-bold mb-4">Event Concluded</h1>
        <p
          className="text-lg mb-8"
          style={{ color: "var(--area-section-main-muted)" }}
        >
          This event has already taken place. Check out photos from the event
          below.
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
  );
}

export function Description({
  eventDescription,
  startDate,
  endDate,
  isDateTbc,
}: {
  eventDescription: string;
  startDate?: Date;
  endDate?: Date;
  isDateTbc: boolean;
}) {
  return (
    <div className="p-6" style={{ color: "var(--area-page-text)" }}>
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
          <p className="text-sm" style={{ color: "var(--area-page-muted)" }}>
            Ends TBC
          </p>
        ) : endDate ? (
          <p className="text-sm" style={{ color: "var(--area-page-muted)" }}>
            Ends {format(endDate, "h:mmaaa")}
          </p>
        ) : null}
      </div>
    </div>
  );
}

export function Venue({
  location,
  directionsHref,
}: {
  location: EventModelType["location"];
  directionsHref?: string;
}) {
  return (
    <div className="p-3" style={{ color: "var(--area-page-text)" }}>
      <div className="px-3 pb-5">
        <p
          className="text-xs font-semibold uppercase tracking-[0.24em]"
          style={{ color: "var(--area-page-muted)" }}
        >
          Venue
        </p>
        <p className="mt-2 text-2xl font-black tracking-tight">
          {location?.name || "Venue TBC"}
        </p>
        {location?.address ? (
          <p
            className="mt-2 whitespace-pre-line text-sm leading-6"
            style={{ color: "var(--area-page-muted)" }}
          >
            {location.address}
          </p>
        ) : null}
      </div>

      {typeof location?.lat === "number" &&
      typeof location?.lng === "number" ? (
        process.env.NODE_ENV === "development" ? (
          <div
            className="flex h-[320px] w-full items-center justify-center rounded-md border text-sm font-medium"
            style={{
              background: "#fff",
              borderColor: "var(--area-page-muted)",
              color: "var(--area-page-muted)",
            }}
          >
            Map Placeholder (lat: {location.lat}, lng: {location.lng})
          </div>
        ) : (
          <MapDisplay lat={location.lat} lng={location.lng} />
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
          <p className="text-sm" style={{ color: "var(--area-page-muted)" }}>
            Directions will appear once a venue location is available.
          </p>
        )}
      </div>
    </div>
  );
}
