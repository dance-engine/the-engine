import type { ComponentType, ReactNode } from "react";
import type { EventResponseType } from "@dance-engine/schemas/events";
import type { OrganisationType } from "@dance-engine/schemas/organisation";
import type { EventPageComponents, EventSections } from "@dance-engine/ui/event/eventPage";
import type { Palette } from "@dance-engine/ui/theme/palette";
import type { STANDARD_EVENT_LAYOUT } from "@dance-engine/utils/solo-themes";
import type { NavigationLink } from "@/components/header/TopLevelNavigation";
import type { PageSection } from "@/lib/sanity/content";
import type { SanityProjectConfig } from "@/lib/sanity/projects";

export type SectionType = PageSection["_type"];

export type SectionOf<K extends SectionType> = Extract<PageSection, { _type: K }>;

export type RenderSectionOptions = { compact?: boolean };

export type SectionProps<K extends SectionType> = {
  section: SectionOf<K>;
  project: SanityProjectConfig;
  /** The org's slug (e.g. for loading its events from Dance Engine). */
  organisation: string;
  /** True when the section is rendered as an item inside a sectionGrid. */
  compact?: boolean;
  /** Renders a nested section with the active theme (used by sectionGrid). */
  renderSection: (section: PageSection, options?: RenderSectionOptions) => ReactNode;
};

/** One component per Sanity section type. The default theme must provide all of them. */
export type SectionComponents = {
  [K in SectionType]: ComponentType<SectionProps<K>>;
};

export type PageShellProps = { children: ReactNode };

/** Site header. Data (org, navigation links) is loaded by components/header/Header.tsx. */
export type HeaderProps = { org: OrganisationType; links: NavigationLink[] };

/** The events listing, inside the theme's header and page shell. */
export type EventsPageProps = {
  org: OrganisationType;
  /** The org's slug. */
  organisation: string;
  /** The events API's response, for useListedEvents. */
  events: EventResponseType[];
  /** Opened with ?preview: draft events are listed too. */
  preview: boolean;
};

/**
 * A way of laying out event pages. PageLayout places the sections; `sections` replaces some of them for this
 * layout only. Every component here and in `eventSections` needs its own "use client" file: the event page is
 * drawn in the browser, and only client components can be handed to it.
 */
export type EventLayout = {
  PageLayout: EventPageComponents["PageLayout"];
  sections?: Partial<EventSections>;
};

/** A complete theme. Only the default theme is written this way. */
export type ResolvedTheme = {
  /** The full name, including the variant if one was applied ("<theme>--<variant>"). */
  name: string;
  /** null = no header on any page. */
  Header: ComponentType<HeaderProps> | null;
  PageShell: ComponentType<PageShellProps>;
  sections: SectionComponents;
  eventSections: EventSections;
  /** The default theme's event layouts plus the theme's own, keyed by name. */
  eventLayouts: Record<string, EventLayout> & Record<typeof STANDARD_EVENT_LAYOUT, EventLayout>;
  palette?: Palette;
  EventsPage?: ComponentType<EventsPageProps>;
};

/** The parts a theme or a variant can change. Leave a part out to keep what's underneath. */
export type ThemeParts = {
  /** Set to null for no header (the header's menu links are then not loaded either). */
  Header?: ComponentType<HeaderProps> | null;
  PageShell?: ComponentType<PageShellProps>;
  sections?: Partial<SectionComponents>;
  /** Parts of the event page, changed in every event layout (unless the layout has its own). */
  eventSections?: Partial<EventSections>;
  /**
   * Event layouts to add. One named the same as a layout underneath replaces it. To be chosen in core, a new
   * one must also be listed under the theme's `eventLayouts` in packages/utils/src/solo-themes.ts.
   */
  eventLayouts?: Record<string, EventLayout>;
  /** The theme's own colours, used on every page where neither the organisation nor the event has chosen any. */
  palette?: Palette;
  /** The events listing (/events, and / unless the site is single-page). Left out, it's the standard listing. */
  EventsPage?: ComponentType<EventsPageProps>;
};

/** A sub-theme: changes on top of its theme, chosen in Edge Config as "<theme>--<variant>". */
export type ThemeVariant = ThemeParts;

/**
 * A theme override: anything left out falls back to the default theme,
 * so a theme only needs to contain the sections it changes.
 */
export type Theme = ThemeParts & {
  name: string;
  /** Sub-themes keyed by variant name. Each must also be listed in packages/utils/src/solo-themes.ts. */
  variants?: Record<string, ThemeVariant>;
};

/** The default theme: complete, and it can have variants of its own like any other theme. */
export type DefaultTheme = ResolvedTheme & Pick<Theme, "variants">;
