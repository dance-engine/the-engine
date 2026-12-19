import type { ComponentType, ReactNode } from "react";
import { stegaClean } from "next-sanity";
import type { PageSection, SanityContentPage } from "@/lib/sanity/content";
import type { SanityProjectConfig } from "@/lib/sanity/projects";
import { resolveTheme } from "./themes/registry";
import { sectionAccentOverrideClasses, sectionBackground, sectionBackgroundClasses } from "./themes/shared";
import type { RenderSectionOptions, SectionProps, SectionType } from "./themes/types";

/** Renders a Sanity page using the org's content theme, falling back to the default theme. */
export default function SanityPage({
  page,
  project,
  organisation,
  theme: themeName,
}: {
  page: SanityContentPage;
  project: SanityProjectConfig;
  organisation: string;
  theme?: string | null;
}) {
  const theme = resolveTheme(themeName);

  const renderSection = (section: PageSection, options: RenderSectionOptions = {}): ReactNode => {
    // Correlated union: the component for section._type takes that section's own type.
    const Component = theme.sections[section._type] as ComponentType<SectionProps<SectionType>> | undefined;
    if (!Component) return null;
    const rendered = (
      <Component
        key={section._key}
        section={section}
        project={project}
        organisation={organisation}
        compact={options.compact}
        renderSection={renderSection}
      />
    );
    // A section's "Background colour" (offered on sections without a colour of their own, and on testimonials,
    // whose own band then gives way to it) wraps it in that
    // colour. In a grid or sidebar the wrapper fills the cell, as the section itself does.
    // A "Between sections" countdown paints its colour on its own card (the row it sits on has no height).
    const paintsOwnBackground = !options.compact && section._type === "countdownSection" && stegaClean(section.placement) === "between";
    const background = paintsOwnBackground ? undefined : sectionBackground(section);
    if (!background) return rendered;
    return (
      <div key={section._key} data-slope-fill="" data-section-background="" className={`${sectionBackgroundClasses[background]} ${options.compact ? "h-full" : ""}`}>
        {/* display: contents, so it adds no box; it only swaps out decorations that match the background colour. */}
        {sectionAccentOverrideClasses[background] ? <div className={`contents ${sectionAccentOverrideClasses[background]}`}>{rendered}</div> : rendered}
      </div>
    );
  };

  return (
    <theme.PageShell>
      {page.sections?.map((section) => renderSection(section))}
    </theme.PageShell>
  );
}
