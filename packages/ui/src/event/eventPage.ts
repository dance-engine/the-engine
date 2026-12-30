import type { ComponentProps, ComponentType, ReactNode } from "react";
import type { EventModelType } from "@dance-engine/schemas/events";
import type EventExternalTickets from "./EventExternalTickets";
import type EventFactsPanel from "./EventFactsPanel";
import type EventHeroBanner from "./EventHeroBanner";
import type EventTicketing from "./EventTicketing";

// What Event.tsx gives each part of an event page. The components themselves belong to the solo site's themes
// (apps/clients/solo/components/content/themes): Event.tsx loads the event and works out its state, themes draw it.

export type EventAboutProps = {
  /** The description as sanitised HTML. */
  eventDescription: string;
  startDate?: Date;
  endDate?: Date;
  isDateTbc: boolean;
};

export type EventVenueProps = { location: EventModelType["location"]; directionsHref?: string };

export type EventConcludedProps = { eventKsuid: string };

export type EventPreviousEventProps = { orgSlug: string; previousEventKsuid: string };

/** The parts of an event page a theme or an event layout can replace. */
export type EventSections = {
  Hero: ComponentType<ComponentProps<typeof EventHeroBanner>>;
  Facts: ComponentType<ComponentProps<typeof EventFactsPanel>>;
  Tickets: ComponentType<ComponentProps<typeof EventTicketing>>;
  /** In place of Tickets when they're sold on another site. */
  ExternalTickets: ComponentType<ComponentProps<typeof EventExternalTickets>>;
  /** In place of Tickets once the event is over. */
  Concluded: ComponentType<EventConcludedProps>;
  PreviousEvent: ComponentType<EventPreviousEventProps>;
  About: ComponentType<EventAboutProps>;
  Venue: ComponentType<EventVenueProps>;
};

/** The page's sections, already rendered, for the layout to place. */
export type EventPageLayoutProps = {
  hero: ReactNode;
  facts: ReactNode;
  /** Photos from the event before; null when there isn't one. */
  previousEvent: ReactNode;
  /** Tickets, ExternalTickets or Concluded, whichever applies. Place it once. */
  booking: ReactNode;
  /** null once the event is over. */
  about: ReactNode;
  /** null once the event is over. */
  venue: ReactNode;
};

/** Everything needed to draw an event page: the layout, and a component for every section. */
export type EventPageComponents = EventSections & { PageLayout: ComponentType<EventPageLayoutProps> };
