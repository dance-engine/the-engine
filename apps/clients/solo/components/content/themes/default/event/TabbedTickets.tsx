"use client";

import type { ComponentProps } from "react";
import EventTicketing from "@dance-engine/ui/event/EventTicketing";

/** The "tabbed-selector" event layout's tickets: passes or individual tickets, with buttons to switch. */
export default function TabbedTickets(props: ComponentProps<typeof EventTicketing>) {
  return <EventTicketing {...props} tabbed />;
}
