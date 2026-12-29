import { format } from "date-fns";
import type { EventModelType } from "@dance-engine/schemas/events";

/** An event's dates as its page shows them. */
export function getEventDates(event: Pick<EventModelType, "starts_at" | "ends_at">) {
  const isDateTbc = typeof event.starts_at === "string" && event.starts_at.startsWith("1900-01-01");
  const startDate = event.starts_at ? new Date(event.starts_at) : undefined;
  const endDate = event.ends_at ? new Date(event.ends_at) : undefined;
  // An event that runs past 6am the next day shows its end date too, not just the time.
  const endDateDisplayThreshold = startDate ? new Date(startDate) : undefined;
  if (endDateDisplayThreshold) {
    endDateDisplayThreshold.setDate(endDateDisplayThreshold.getDate() + 1);
    endDateDisplayThreshold.setHours(6, 0, 0, 0);
  }
  const showEndDate = Boolean(endDate && endDateDisplayThreshold && endDate > endDateDisplayThreshold);
  const start = isDateTbc ? "TBC" : startDate ? format(startDate, "EEEE d MMMM yyyy") : "Date TBC";
  const timeRange = isDateTbc
    ? "TBC"
    : startDate && endDate
      ? `${format(startDate, "h:mm a")} – ${format(endDate, "h:mm a")}`
      : startDate
        ? format(startDate, "h:mm a")
        : "Time TBC";
  return { startDate, endDate, showEndDate, start, timeRange };
}
