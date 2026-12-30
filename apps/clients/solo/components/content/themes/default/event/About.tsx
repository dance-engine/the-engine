"use client";

import type { CSSProperties } from "react";
import { format } from "date-fns";
import type { EventAboutProps } from "@dance-engine/ui/event/eventPage";

export default function About({ eventDescription, startDate, endDate, isDateTbc }: EventAboutProps) {
  return (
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
  );
}
