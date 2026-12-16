"use client";

import EventHeroBanner from "@dance-engine/ui/event/EventHeroBanner";
import { getEventTheme } from "@dance-engine/ui/event/lib/organisationTheme";
import { createEvent } from "@dance-engine/schemas/events";
import type { OrganisationType } from "@dance-engine/schemas/organisation";
import MediaGalleryClient from "./MediaGalleryClient";

interface MediaGalleryPageClientProps {
  event: any; // raw event data
  org: OrganisationType;
  eventKsuid: string;
  orgSlug: string;
}

export default function MediaGalleryPageClient({ event, org, eventKsuid, orgSlug }: MediaGalleryPageClientProps) {
  const eventObj = event ? createEvent(event) : null;
  const organisationTheme = getEventTheme(org, eventObj?.theme);

  return (
    <div className="w-full" style={{ background: "var(--area-page)", color: "var(--area-page-text)" }}>
      <style data-theme-preview-event={organisationTheme.previewEventTheme} dangerouslySetInnerHTML={{ __html: organisationTheme.cssText }} />
      {eventObj && (
        <EventHeroBanner event={eventObj} org={org} theme={organisationTheme} />
      )}
      <div className="w-full max-w-7xl mx-auto px-4 py-8">
        <MediaGalleryClient eventKsuid={eventKsuid} orgSlug={orgSlug} />
      </div>
    </div>
  );
}
