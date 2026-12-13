import "server-only";

import { draftMode, headers } from "next/headers";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import type { CSSProperties } from "react";
import { getOrganisationTheme, readableText } from "@dance-engine/ui/event/lib/organisationTheme";
import type { OrganisationType } from "@dance-engine/schemas/organisation";
import Header from "@/components/header/Header";
import DanceEngineFooter from "@/components/footer/DanceEngine";
import SanityPage from "@/components/content/SanityPage";
import { orgCustomColourVariables } from "@/components/content/themes/shared";
import { getPreviewContentPage, getPublishedContentPage } from "@/lib/sanity/content";
import {
  getSanityPreviewToken,
  getSanityProjectForOrganisation,
  getSanityStudioUrl,
} from "@/lib/sanity/projects";

export { HOME_PAGE_SLUG } from "@/lib/sanity/content";

export async function getOrganisationSettings(organisation: string): Promise<OrganisationType | null> {
  try {
    const response = await fetch(`${process.env.NEXT_PUBLIC_DANCE_ENGINE_API}/public/${organisation}/settings`, {
      next: { revalidate: 30, tags: [`org-settings-${organisation}`] },
    });
    if (!response.ok) return null;
    const data = (await response.json()) as { organisation?: OrganisationType };
    return data.organisation || null;
  } catch {
    return null;
  }
}

export async function getSanityPageMetadata(organisation: string, slug: string): Promise<Metadata> {
  const project = await getSanityProjectForOrganisation(organisation);
  if (!project) return {};
  const page = await getPublishedContentPage(project, slug);
  return page ? { title: page.title, description: page.seoDescription } : {};
}

/**
 * The org's theme colours (core app → Settings → Theme) as CSS variables, so header and section
 * components can use them in classes, e.g. hover:bg-(--org-color-primary). Put on a page's outer element.
 */
export function organisationColourVariables(org: OrganisationType): CSSProperties {
  const orgTheme = getOrganisationTheme(org);
  return {
    "--org-color-primary": orgTheme.primary,
    "--org-color-primary-text": readableText(orgTheme.primary),
    "--org-color-secondary": orgTheme.secondary,
    "--org-color-secondary-text": readableText(orgTheme.secondary),
    // Only the colours the org has set, for the default theme to use over its own colours.
    ...orgCustomColourVariables(org),
  } as CSSProperties;
}

/**
 * The site owner's own CSS (core app → Theme → Custom CSS), for overriding a specific part of a theme.
 * It goes in a <style> after the theme's styles and outside any CSS layer, so it beats the theme's
 * Tailwind classes (all in layers) whatever their specificity. It's the owner's to write; the only
 * change here is that a closing style tag in it can't end the <style> early and add HTML to the page.
 */
export function organisationCustomCss(org: OrganisationType): string {
  const theme = (org as { theme?: { css_vars?: string } }).theme;
  return (theme?.css_vars ?? "").trim().replace(/<\/(style)/gi, "<\\/$1");
}

export async function SanityContentRoute({
  organisation,
  slug,
  org: preloadedOrg,
}: {
  organisation: string;
  slug: string;
  org?: OrganisationType | null;
}) {
  const project = await getSanityProjectForOrganisation(organisation);
  if (!project) notFound();

  const draftModeStore = await draftMode();
  const previewToken = draftModeStore.isEnabled
    ? getSanityPreviewToken(project.projectId)
    : null;
  const studioUrl = draftModeStore.isEnabled ? getSanityStudioUrl() : null;
  if (draftModeStore.isEnabled && (!previewToken || !studioUrl)) {
    throw new Error(`Sanity preview is not fully configured for project ${project.projectId}`);
  }

  const [page, fetchedOrg] = await Promise.all([
    previewToken
      ? getPreviewContentPage(project, slug, previewToken, studioUrl!)
      : getPublishedContentPage(project, slug),
    preloadedOrg === undefined ? getOrganisationSettings(organisation) : Promise.resolve(preloadedOrg),
  ]);
  if (!page) notFound();

  const org = fetchedOrg || ({ name: "Unknown Organisation", organisation: "unknown-org" } as OrganisationType);
  // Set by middleware from the org→theme map in Vercel edge config ("default" when none is set).
  const theme = (await headers()).get("x-site-theme");

  const orgColourVariables = organisationColourVariables(org);
  const customCss = organisationCustomCss(org);

  return (
    <div className="flex min-h-screen flex-col" style={orgColourVariables}>
      {customCss && <style id="org-custom-css" dangerouslySetInnerHTML={{ __html: customCss }} />}
      <Header org={org} />
      <div className="flex-1"><SanityPage page={page} project={project} organisation={organisation} theme={theme} /></div>
      <DanceEngineFooter org={organisation} mode="dark" />
    </div>
  );
}
