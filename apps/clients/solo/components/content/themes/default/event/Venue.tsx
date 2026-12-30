"use client";

import dynamic from "next/dynamic";
import type { EventVenueProps } from "@dance-engine/ui/event/eventPage";

const MapDisplay = dynamic(() => import("@dance-engine/ui/Map"), {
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

export default function Venue({ location, directionsHref }: EventVenueProps) {
  return (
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
          <p
            className="text-sm"
            style={{ color: "var(--area-page-muted)" }}
          >
            Directions will appear once a venue location is available.
          </p>
        )}
      </div>
    </div>
  );
}
