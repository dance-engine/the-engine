"use client";

import { generateHTML } from "@tiptap/core";
import { resolveEventTheme } from "./themes";
import type { EventThemeName } from "./themes/names";
import { EventModelType } from "@dance-engine/schemas/events";
import { OrganisationType } from "@dance-engine/schemas/organisation";
import { richTextRenderExtensions } from "../richText";
import { getFacts } from "./getFacts";
import EventFooter from "./EventFooter";
import { getHero } from "./EventHeroBanner";
import EventTicketing from "./EventTicketing";
import { getOrganisationTheme } from "./lib/organisationTheme";
import type { ThemeFields } from "../theme/palette";

const PREVIEW_SCOPE = ".event-preview-root";

const sampleDescription = JSON.stringify({
  type: "doc",
  content: [
    {
      type: "paragraph",
      content: [
        {
          type: "text",
          text: "A themed social weekend with classes, parties and a tidy checkout flow.",
        },
      ],
    },
    {
      type: "bulletList",
      content: [
        {
          type: "listItem",
          content: [
            {
              type: "paragraph",
              content: [{ type: "text", text: "Daytime workshops" }],
            },
          ],
        },
        {
          type: "listItem",
          content: [
            {
              type: "paragraph",
              content: [{ type: "text", text: "Evening social dancing" }],
            },
          ],
        },
      ],
    },
  ],
});

const sampleOrg: OrganisationType = {
  name: "Sample Dance Festival",
  organisation: "sample-dance-festival",
  description: "Preview organisation",
  account_id: "acct_preview",
  banner: "",
  banner_overlay: "",
  logo: "",
  logo_secondary_url: "",
  logo_icon_url: "",
  status: "active",
};

const sampleEvent = {
  entity_type: "EVENT",
  ksuid: "preview-event",
  name: "Spring Social Weekend",
  description: sampleDescription,
  banner: "",
  starts_at: "2026-04-02T14:00:00.000Z",
  ends_at: "2026-04-02T23:30:00.000Z",
  category: ["workshop", "party"],
  capacity: 250,
  status: "live",
  location: {
    entity_type: "LOCATION",
    ksuid: "preview-location",
    name: "Wellington Rooms",
    address: "Mount Pleasant\nLiverpool",
    lat: 53.4038,
    lng: 2.9706,
  },
  meta: {
    highlight_bundle_ksuid: "preview-full-pass",
  },
  bundles: [
    {
      ksuid: "preview-full-pass",
      entity_type: "BUNDLE",
      parent_event_ksuid: "preview-event",
      name: "Full Pass",
      description: "Best value access to the full event.",
      includes: ["preview-class", "preview-party"],
      primary_price: 6500,
      primary_price_name: "Standard",
      secondary_price: 5200,
      secondary_price_name: "Student",
      status: "live",
    },
  ],
  items: {
    "preview-class": {
      ksuid: "preview-class",
      entity_type: "ITEM",
      parent_event_ksuid: "preview-event",
      name: "Workshop Ticket",
      description: "Access to the daytime workshops.",
      primary_price: 2800,
      primary_price_name: "Standard",
      secondary_price: 2200,
      secondary_price_name: "Student",
      status: "live",
    },
    "preview-party": {
      ksuid: "preview-party",
      entity_type: "ITEM",
      parent_event_ksuid: "preview-event",
      name: "Party Ticket",
      description: "Entry to the evening social and performances.",
      primary_price: 1800,
      primary_price_name: "Standard",
      secondary_price: 1400,
      secondary_price_name: "Student",
      status: "live",
    },
  },
} as EventModelType;

const getScopedThemeCss = (cssText: string) =>
  cssText.replaceAll(":root", PREVIEW_SCOPE);

const getPreviewOrg = (theme: ThemeFields) =>
  ({
    ...sampleOrg,
    theme,
  }) as OrganisationType;

const getHighlightBundleLabel = (event: EventModelType) => {
  const highlightBundleKsuid =
    typeof event.meta?.highlight_bundle_ksuid === "string"
      ? event.meta.highlight_bundle_ksuid
      : undefined;

  return (
    event.bundles?.find((bundle) => bundle.ksuid === highlightBundleKsuid)
      ?.name || "Tickets"
  );
};

export default function EventPreview({
  theme,
  layout = "default",
  mode,
}: {
  theme: ThemeFields;
  layout?: EventThemeName;
  mode: "light" | "dark";
}) {
  const components = resolveEventTheme(layout);
  const {PageLayout, Hero, FactsPanel, Description, Venue} = components;
  const org = getPreviewOrg(theme);
  const organisationTheme = getOrganisationTheme(org);
  const scopedCss = getScopedThemeCss(organisationTheme.cssText);
  const event = sampleEvent;
  const startDate = event.starts_at ? new Date(event.starts_at) : undefined;
  const endDate = event.ends_at ? new Date(event.ends_at) : undefined;
  const hasTicketItems = Object.values(event.items || {}).some((item) => Boolean(item));

  const highlightPassLabel = getHighlightBundleLabel(event);
  const eventDescription = event.description
    ? generateHTML(JSON.parse(event.description), richTextRenderExtensions)
    : "";

  return (
    <div className="h-full overflow-y-auto bg-gray-100">
      <style dangerouslySetInnerHTML={{ __html: scopedCss }} />
      <div className="px-4 py-4">
        <div
          className="event-preview-root origin-top overflow-hidden rounded-2xl border border-gray-200 shadow-sm select-none"
          data-dev-color-scheme={mode}
          style={{
            width: "128%",
            transform: "scale(0.78)",
            transformOrigin: "top left",
          }}
        >
          <div
            className="pointer-events-none min-h-screen"
            style={{
              backgroundColor: "var(--area-page)",
              color: "var(--area-page-text)",
            }}
          >
            <PageLayout
              hero={<Hero {...getHero({event, org, theme: organisationTheme})} />}
              facts={<FactsPanel {...getFacts(event)} highlightedPassLabel={highlightPassLabel} />}
              gallery={null}
              booking={<EventTicketing event={event} org={org} components={components} hasTicketItems={hasTicketItems} salesDisabled />}
              description={<Description {...{eventDescription, startDate, endDate}} isDateTbc={false} />}
              venue={<Venue location={event.location} />}
            />
            <EventFooter org={org} theme={organisationTheme} />
          </div>
        </div>
      </div>
    </div>
  );
}
