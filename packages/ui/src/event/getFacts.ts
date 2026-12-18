import { format } from "date-fns";
import type { EventModelType } from "@dance-engine/schemas/events";

const isTbcDateValue = (value?: string): boolean =>
  typeof value === "string" && value.startsWith("1900-01-01");

export function getFacts(event: EventModelType) {
  const isDateTbc = isTbcDateValue(event.starts_at);
  const startDate = event.starts_at ? new Date(event.starts_at) : undefined;
  const endDate = event.ends_at ? new Date(event.ends_at) : undefined;
  const endDateDisplayThreshold = startDate ? new Date(startDate) : undefined;
  if (endDateDisplayThreshold) {
    endDateDisplayThreshold.setDate(endDateDisplayThreshold.getDate() + 1);
    endDateDisplayThreshold.setHours(6, 0, 0, 0);
  }
  const showEndDate =
    startDate &&
    endDate &&
    endDateDisplayThreshold &&
    endDate > endDateDisplayThreshold;
  const start = isDateTbc
    ? "TBC"
    : startDate
      ? format(startDate, "EEEE d MMMM yyyy")
      : "Date TBC";
  const timeRange = isDateTbc
    ? "TBC"
    : startDate && endDate
      ? `${format(startDate, "h:mm a")} – ${format(endDate, "h:mm a")}`
      : startDate
        ? format(startDate, "h:mm a")
        : "Time TBC";

  return {
    startDate,
    endDate,
    showEndDate,
    start,
    timeRange,
    location: event.location,
    isDateTbc,
  };
}
