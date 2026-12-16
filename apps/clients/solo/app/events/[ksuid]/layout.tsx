import type { ReactNode } from "react";
import { TicketCartProvider } from "@dance-engine/ui/event/contexts/TicketCartContext";

export default async function EventLayout({
  children,
  params,
}: {
  children: ReactNode;
  params: Promise<{ ksuid: string }>;
}) {
  const { ksuid } = await params;
  return <TicketCartProvider key={ksuid}>{children}</TicketCartProvider>;
}
