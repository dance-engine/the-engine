"use client";

import type { ComponentProps } from "react";
import EventTicketing from "@dance-engine/ui/event/EventTicketing";

/** The "invite" event layout's tickets: a pass per row, with the order beside them. */
export default function InviteTickets(props: ComponentProps<typeof EventTicketing>) {
  return <EventTicketing {...props} summaryBeside />;
}
