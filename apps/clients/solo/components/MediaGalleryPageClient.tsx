"use client";

import EventHeroBanner from "@dance-engine/ui/event/EventHeroBanner";
import { getEventTheme } from "@dance-engine/ui/event/lib/organisationTheme";
import { createEvent } from "@dance-engine/schemas/events";
import type { OrganisationType } from "@dance-engine/schemas/organisation";
import type { Palette } from "@dance-engine/ui/theme/palette";
import MediaGalleryClient from "./MediaGalleryClient";

interface MediaGalleryPageClientProps {
  event: any; // raw event data
  org: OrganisationType;
  eventKsuid: string;
  orgSlug: string;
  /** The site theme's own colours, used where neither the event nor the organisation has chosen any. */
  defaultPalette?: Palette;
}

export default function MediaGalleryPageClient({ event, org, eventKsuid, orgSlug, defaultPalette }: MediaGalleryPageClientProps) {
  const eventObj = event ? createEvent(event) : null;
  const organisationTheme = getEventTheme(org, eventObj?.theme, defaultPalette);

  return (
    <div className="w-full" style={{ background: "var(--area-page)", color: "var(--area-page-text)" }}>
      <style data-theme-preview-event={organisationTheme.previewEventTheme} data-theme-preview-defaults={organisationTheme.previewDefaults} dangerouslySetInnerHTML={{ __html: organisationTheme.cssText }} />
      {eventObj && (
        <EventHeroBanner event={eventObj} org={org} theme={organisationTheme} />
      )}
      <div className="w-full max-w-7xl mx-auto px-4 py-8">
        <MediaGalleryClient eventKsuid={eventKsuid} orgSlug={orgSlug} />
      </div>
    </div>
  );
}
