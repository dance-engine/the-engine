import { headers } from "next/headers"

import { OrganisationType } from "@dance-engine/schemas/organisation"
import { readableText } from "@dance-engine/ui/event/lib/organisationTheme"
import { resolveTheme } from "@/components/content/themes/registry"
import { orgCustomColours } from "@/components/content/themes/shared"
import OrgColourStyle from "@/components/OrgColourStyle"
import { ORG_COLOURS_CLASS } from "@/lib/orgColourCss"
import { HOME_PAGE_SLUG, getPublishedMenu, getPublishedNavigationPages } from "@/lib/sanity/content"
import { getSanityProjectForOrganisation } from "@/lib/sanity/projects"
import type { NavigationLink } from "./TopLevelNavigation"

// Single-page sites use the home page's Menu section; other sites link to their top-level pages.
async function getNavigationLinks(
  project: NonNullable<Awaited<ReturnType<typeof getSanityProjectForOrganisation>>>,
  singlePageSite: boolean,
): Promise<NavigationLink[]> {
  if (singlePageSite) {
    const menu = await getPublishedMenu(project, HOME_PAGE_SLUG);
    return menu.map((link) => ({ key: link._key, title: link.title, href: link.href, external: link.external, button: link.button }));
  }

  // The "Home" link stands for the home page, so the Sanity page at /home isn't listed again under its own title.
  const pages = await getPublishedNavigationPages(project);
  return [
    { key: "home", title: "Home", href: "/" },
    ...pages
      .filter((page) => page.slug !== HOME_PAGE_SLUG)
      .map((page) => ({ key: page._id, title: page.title, href: `/${page.slug}` })),
  ];
}

// The org's theme colours (core app → Settings → Theme) and the CSS variable each one is published as.
const DEV_COLOUR_VARIABLES = [
  ["primary", "--org-custom-primary"],
  ["secondary", "--org-custom-secondary"],
  ["accent", "--org-custom-accent"],
  ["backgroundLight", "--org-custom-background-light"],
  ["backgroundDark", "--org-custom-background-dark"],
  ["surfaceLight", "--org-custom-surface-light"],
  ["surfaceDark", "--org-custom-surface-dark"],
  ["header", "--org-custom-header"],
] as const;

// Dev-only: one small block per org colour, filled with the colour and labelled with its variable name and value.
// Colours the org hasn't set are shown as a dashed outline, since themes then use their own fallbacks.
function DevColourSwatches({ org }: { org: OrganisationType }) {
  const colours = orgCustomColours(org);
  return (
    <span className="inline-flex flex-wrap items-center justify-center gap-1 align-middle">
      {DEV_COLOUR_VARIABLES.map(([key, variable]) => {
        const colour = colours[key];
        return colour ? (
          <span
            key={key}
            title={`${variable}: ${colour}`}
            className="rounded-sm px-1 ring-1 ring-black/10"
            style={{ backgroundColor: colour, color: readableText(colour) }}
          >
            {variable} {colour}
          </span>
        ) : (
          <span key={key} title={`${variable}: not set`} className="rounded-sm px-1 text-neutral-400 outline-1 outline-dashed outline-neutral-300">
            {variable} not set
          </span>
        );
      })}
    </span>
  );
}

// Loads the header's data, then renders it with the org's theme (set by middleware from Vercel config).
const Header = async ({org}:{org: OrganisationType}) => {
  const requestHeaders = await headers();
  const organisation = requestHeaders.get("x-site-org") || "default-org";
  const requestedTheme = requestHeaders.get("x-site-theme") || "default";
  const theme = resolveTheme(requestedTheme);
  const ThemeHeader = theme.Header;
  // A theme (or variant) with Header: null shows no header, so its links aren't loaded.
  const project = ThemeHeader ? await getSanityProjectForOrganisation(organisation) : null;
  const links = project ? await getNavigationLinks(project, Boolean(org?.single_page_site)) : [];

  return <>
    {/* Dev-only banner. relative z-50 keeps it above theme headers that reach upwards over it
        (e.g. modern-edge's slanted black background). */}
    {process.env.NODE_ENV === "development" && (
      <div className="relative z-50 w-full bg-neutral-50 px-2 py-px text-center font-mono text-[10px] leading-tight text-neutral-800">
        theme: {theme.name}
        {theme.name !== requestedTheme && ` (requested "${requestedTheme}" is not registered)`}
        {" · "}org: {organisation}
        {" · "}<DevColourSwatches org={org} />
      </div>
    )}
    {/* The header carries the org's colour variables itself, since on the event pages it sits outside any
        org-colours element. display: contents, so the wrapper changes nothing about the header's layout. */}
    {ThemeHeader && (
      <div className={`${ORG_COLOURS_CLASS} contents`}>
        <OrgColourStyle org={org} defaults={theme.palette} />
        <ThemeHeader org={org} links={links} />
      </div>
    )}
  </>
}

export default Header
