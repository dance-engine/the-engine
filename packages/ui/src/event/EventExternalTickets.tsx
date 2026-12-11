import { TicketIcon } from "./Icons";

const siteName = (url: string) => {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return undefined;
  }
};

/**
 * Takes the place of ticketing for "External Sales Platform" events: the tickets are sold
 * on another site, so the buy button goes there (new tab, so this page stays open).
 * id="ticket-options" keeps the "Ready to book" button in EventFactsPanel pointing here.
 */
export default function EventExternalTickets({
  ticketsHref,
  destination,
  label,
}: {
  /** Where the button goes: /events/{ksuid}/go, which counts the click and redirects. */
  ticketsHref: string;
  /** The organiser's own link, only used to name their site. */
  destination?: string;
  /** The event's external_cta_label, e.g. "Book on Fatsoma". */
  label?: string;
}) {
  const site = destination ? siteName(destination) : undefined;

  return (
    <section id="ticket-options" className="p-6">
      <p
        className="text-xs font-semibold uppercase tracking-[0.28em]"
        style={{ color: "var(--scheme-surface-muted)" }}
      >
        Tickets
      </p>
      <h2
        className="mt-2 text-3xl font-black tracking-tight"
        style={{ color: "var(--scheme-surface-text)" }}
      >
        Get your tickets
      </h2>
      {site ? (
        <p className="mt-3 text-base" style={{ color: "var(--scheme-surface-muted)" }}>
          Tickets for this event are sold on {site}.
        </p>
      ) : null}
      <a
        href={ticketsHref}
        target="_blank"
        rel="noopener noreferrer"
        className="mt-6 inline-flex items-center justify-center gap-3 border px-6 py-4 text-base font-semibold transition hover:opacity-90"
        style={{
          backgroundColor: "var(--highlight-color)",
          borderColor: "var(--highlight-color)",
          color: "var(--scheme-action-text)",
        }}
      >
        <TicketIcon className="h-5 w-5" />
        {label?.trim() || "Get tickets"}
        <span className="sr-only"> (opens in a new tab)</span>
      </a>
    </section>
  );
}
