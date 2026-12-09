// Theme-independent helpers. Keep data logic here so every theme renders the same content
// and a fix applies to all of them; theme components should only decide layout and styling.
import { createImageUrlBuilder } from "@sanity/image-url";
import type { CSSProperties } from "react";
import type { IconType } from "react-icons";
import type { OrganisationType } from "@dance-engine/schemas/organisation";
import { readableText } from "@dance-engine/ui/event/lib/organisationTheme";
import { FaFacebookF, FaInstagram, FaLinkedinIn, FaTiktok, FaXTwitter, FaYoutube } from "react-icons/fa6";
import { LuAtSign } from "react-icons/lu";
import type { Logo, SocialProfile, Testimonial } from "@/lib/sanity/content";
import type { SanityProjectConfig } from "@/lib/sanity/projects";

type SanityImageSource = Parameters<ReturnType<typeof createImageUrlBuilder>["image"]>[0];

/**
 * Full-size URL for opening an image on its own (e.g. in a new tab): the editor's crop is kept,
 * but no resize or aspect-ratio crop is applied.
 */
export function fullSizeImageUrl(
  project: SanityProjectConfig,
  image?: (SanityImageSource & { asset?: { _ref?: string; url?: string } }) | null,
) {
  if (image?.asset?._ref) return createImageUrlBuilder(project).image(image).auto("format").url();
  return image?.asset?.url;
}

type SanityCropHotspotImage = {
  crop?: { top: number; bottom: number; left: number; right: number };
  hotspot?: { x: number; y: number; height: number; width: number };
};

/** CSS object-position that keeps a Sanity image's hotspot in view after its crop is applied. */
export function hotspotObjectPosition(image?: SanityCropHotspotImage) {
  const crop = image?.crop;
  const hotspot = image?.hotspot;
  const visibleWidth = 1 - (crop?.left || 0) - (crop?.right || 0);
  const visibleHeight = 1 - (crop?.top || 0) - (crop?.bottom || 0);
  const hotspotX = hotspot && visibleWidth > 0
    ? ((hotspot.x - (crop?.left || 0)) / visibleWidth) * 100
    : 50;
  const hotspotY = hotspot && visibleHeight > 0
    ? ((hotspot.y - (crop?.top || 0)) / visibleHeight) * 100
    : 50;
  return `${Math.min(100, Math.max(0, hotspotX))}% ${Math.min(100, Math.max(0, hotspotY))}%`;
}

export function socialPlatformLabel(platform: string) {
  return {
    facebook: "Facebook",
    instagram: "Instagram",
    tiktok: "TikTok",
    youtube: "YouTube",
    linkedin: "LinkedIn",
    x: "X",
    other: "Social",
  }[platform] || "Social";
}

export function socialPlatformIcon(platform: string): IconType {
  return {
    facebook: FaFacebookF,
    instagram: FaInstagram,
    tiktok: FaTiktok,
    youtube: FaYoutube,
    linkedin: FaLinkedinIn,
    x: FaXTwitter,
    other: LuAtSign,
  }[platform] || LuAtSign;
}

export function isSocialProfile(profile: SocialProfile | null): profile is SocialProfile {
  return Boolean(profile?.platform && profile.url);
}

export function isTestimonial(testimonial: Testimonial | null): testimonial is Testimonial {
  return Boolean(testimonial?.name && testimonial.shortQuote);
}

// The highlighted-excerpt matcher is shared with the Studio's excerpt picker, so both agree on what matches.
export { EXCERPT_HIGHLIGHT_MARK, highlightExcerpt } from "@dance-engine/utils/testimonial-excerpt";

export function isLogo(logo: Logo | null): logo is Logo {
  return Boolean(logo?._id && logo.image?.asset);
}

type OrgColourKey =
  | "colour_primary"
  | "colour_secondary"
  | "colour_background_light"
  | "colour_background_dark"
  | "colour_surface_light"
  | "colour_surface_dark";

/** An org theme colour (core app → Settings → Theme) as #rrggbb, or undefined if the org hasn't set a valid one. */
function orgColour(org: OrganisationType | null | undefined, key: OrgColourKey) {
  const theme = (org as { theme?: Partial<Record<OrgColourKey, string>> } | null | undefined)?.theme;
  const value = theme?.[key]?.trim();
  if (!value || !/^#([0-9a-f]{3}|[0-9a-f]{6})$/i.test(value)) return undefined;
  return value.length === 4
    ? `#${value[1]}${value[1]}${value[2]}${value[2]}${value[3]}${value[3]}`.toLowerCase()
    : value.toLowerCase();
}

/** The theme colours the org has actually chosen. Unlike getOrganisationTheme, nothing is filled in with defaults. */
export function orgCustomColours(org: OrganisationType | null | undefined) {
  return {
    primary: orgColour(org, "colour_primary"),
    secondary: orgColour(org, "colour_secondary"),
    backgroundLight: orgColour(org, "colour_background_light"),
    backgroundDark: orgColour(org, "colour_background_dark"),
    surfaceLight: orgColour(org, "colour_surface_light"),
    surfaceDark: orgColour(org, "colour_surface_dark"),
  };
}

/**
 * CSS variables for the colours the org has chosen, each with a readable text colour (white or near-black)
 * in a matching "-text" variable, so text on any of them always comes from the colour it sits on.
 * A variable is left out when the org hasn't set that colour, so the default theme can give each one a
 * fallback that keeps its own look: bg-[var(--org-custom-primary,#ce037d)].
 */
export function orgCustomColourVariables(org: OrganisationType | null | undefined): CSSProperties {
  const { primary, secondary, backgroundLight, backgroundDark, surfaceLight, surfaceDark } = orgCustomColours(org);
  return {
    ...(primary && { "--org-custom-primary": primary, "--org-custom-primary-text": readableText(primary) }),
    ...(secondary && { "--org-custom-secondary": secondary, "--org-custom-secondary-text": readableText(secondary) }),
    ...(backgroundLight && { "--org-custom-background-light": backgroundLight, "--org-custom-background-light-text": readableText(backgroundLight) }),
    ...(backgroundDark && { "--org-custom-background-dark": backgroundDark, "--org-custom-background-dark-text": readableText(backgroundDark) }),
    ...(surfaceLight && { "--org-custom-surface-light": surfaceLight, "--org-custom-surface-light-text": readableText(surfaceLight) }),
    ...(surfaceDark && { "--org-custom-surface-dark": surfaceDark, "--org-custom-surface-dark-text": readableText(surfaceDark) }),
  } as CSSProperties;
}

/** A section's "Background colour" setting: one of the org's theme colours, or unset for the theme's own look. */
export type SectionBackground = "primary" | "secondary" | "backgroundLight" | "backgroundDark" | "surfaceLight" | "surfaceDark";

// Text and rich text (.prose) take the area's colours: muted text at 75%, borders at 20%, links in the text colour.
const onSectionBackground = [
  "text-(--section-fg) [--section-muted:color-mix(in_srgb,var(--section-fg)_75%,transparent)] [--section-border:color-mix(in_srgb,var(--section-fg)_20%,transparent)]",
  "[&_.prose]:[--tw-prose-body:var(--section-fg)] [&_.prose]:[--tw-prose-headings:var(--section-fg)]",
  "[&_.prose]:[--tw-prose-lead:var(--section-fg)] [&_.prose]:[--tw-prose-bold:var(--section-fg)]",
  "[&_.prose]:[--tw-prose-links:var(--section-fg)] [&_.prose]:[--tw-prose-quotes:var(--section-fg)]",
  "[&_.prose]:[--tw-prose-counters:var(--section-muted)] [&_.prose]:[--tw-prose-bullets:var(--section-muted)]",
  "[&_.prose]:[--tw-prose-captions:var(--section-muted)] [&_.prose]:[--tw-prose-quote-borders:var(--section-muted)]",
  "[&_.prose]:[--tw-prose-hr:var(--section-border)] [&_.prose]:[--tw-prose-th-borders:var(--section-border)] [&_.prose]:[--tw-prose-td-borders:var(--section-border)]",
].join(" ");

/**
 * Classes that paint a section in one of the org's theme colours (core app → Settings → Theme), with the
 * readable text worked out for it. They also set --section-bg and --section-fg, which sections without their
 * own colour already read, so a section that paints its own --section-bg background shows the chosen colour too.
 *
 * Colours the org hasn't set fall back to the theme's --theme-fallback-* variables (classy-candela sets these
 * from its palette in PageShell), then to Dance Engine colours. Class strings are written out in full so
 * Tailwind finds them.
 */
export const sectionBackgroundClasses: Record<SectionBackground, string> = {
  primary: `bg-(--section-bg) ${onSectionBackground} [--section-bg:var(--org-custom-primary,var(--theme-fallback-primary,var(--color-keppel-on-light)))] [--section-fg:var(--org-custom-primary-text,var(--theme-fallback-primary-text,var(--color-white)))]`,
  secondary: `bg-(--section-bg) ${onSectionBackground} [--section-bg:var(--org-custom-secondary,var(--theme-fallback-secondary,var(--color-cerise-on-light)))] [--section-fg:var(--org-custom-secondary-text,var(--theme-fallback-secondary-text,var(--color-white)))]`,
  backgroundLight: `bg-(--section-bg) ${onSectionBackground} [--section-bg:var(--org-custom-background-light,var(--theme-fallback-background-light,#f0eefc))] [--section-fg:var(--org-custom-background-light-text,var(--theme-fallback-background-light-text,var(--color-slate-900)))]`,
  backgroundDark: `bg-(--section-bg) ${onSectionBackground} [--section-bg:var(--org-custom-background-dark,var(--theme-fallback-background-dark,var(--color-de-background-dark)))] [--section-fg:var(--org-custom-background-dark-text,var(--theme-fallback-background-dark-text,var(--color-white)))]`,
  surfaceLight: `bg-(--section-bg) ${onSectionBackground} [--section-bg:var(--org-custom-surface-light,var(--theme-fallback-surface-light,var(--color-slate-100)))] [--section-fg:var(--org-custom-surface-light-text,var(--theme-fallback-surface-light-text,var(--color-slate-900)))]`,
  surfaceDark: `bg-(--section-bg) ${onSectionBackground} [--section-bg:var(--org-custom-surface-dark,var(--theme-fallback-surface-dark,#14275e))] [--section-fg:var(--org-custom-surface-dark-text,var(--theme-fallback-surface-dark-text,var(--color-white)))]`,
};

/**
 * On a primary or secondary background, decorations in that same colour (buttons, icons, rules, links, focus rings,
 * highlight bands) would vanish into it. These classes swap that colour for the section's text colour (white on
 * dark colours, near-black on light ones), with the section colour as its text, for everything inside.
 *
 * They go on an element inside the one with sectionBackgroundClasses: they read the --section-bg and --section-fg
 * it worked out, and redefining the colours on that same element would make them refer to themselves. Every name a
 * theme uses for these colours is covered: --org-custom-* (default theme), --org-color-* (modern-edge, event
 * lists), --cc-* (classy-candela) and --cn-* (cool-nights).
 */
export const sectionAccentOverrideClasses: Partial<Record<SectionBackground, string>> = {
  primary:
    "[--org-custom-primary:var(--section-fg)] [--org-custom-primary-text:var(--section-bg)] [--org-color-primary:var(--section-fg)] [--org-color-primary-text:var(--section-bg)] [--cc-action:var(--section-fg)] [--cc-action-text:var(--section-bg)] [--cn-action:var(--section-fg)] [--cn-action-text:var(--section-bg)] [--cn-kicker:var(--section-fg)]",
  secondary:
    "[--org-custom-secondary:var(--section-fg)] [--org-custom-secondary-text:var(--section-bg)] [--org-color-secondary:var(--section-fg)] [--org-color-secondary-text:var(--section-bg)] [--cc-wine:var(--section-fg)] [--cc-wine-text:var(--section-bg)] [--cn-navy:var(--section-fg)] [--cn-navy-text:var(--section-bg)]",
};

/** The section's background setting, if it has a valid one. */
export function sectionBackground(section: unknown): SectionBackground | undefined {
  const value = (section as { background?: string } | null)?.background;
  const clean = typeof value === "string" ? value.replace(/[​-‍⁠-⁤﻿]/g, "") : undefined;
  return clean && Object.prototype.hasOwnProperty.call(sectionBackgroundClasses, clean) ? (clean as SectionBackground) : undefined;
}

/** A section's "Heading size" setting. Normal (or unset) leaves the theme's own heading size alone. */
export type HeadingSize = "normal" | "big" | "massive";

/**
 * Big and massive scale the heading relative to the size each theme already gives it (em units on an inner
 * element), so every theme keeps its own proportions and breakpoints. Class strings are written out in full
 * so Tailwind finds them.
 */
export const headingSizeClasses: Record<Exclude<HeadingSize, "normal">, string> = {
  big: "block text-[1.35em] leading-[1.15] break-words",
  massive: "block text-[1.8em] leading-[1.05] break-words",
};

/** The section's heading size setting, if it has a valid one other than normal. */
export function headingSize(section: unknown): Exclude<HeadingSize, "normal"> | undefined {
  const value = (section as { headingSize?: string } | null)?.headingSize;
  const clean = typeof value === "string" ? value.replace(/[​-‍⁠-⁤﻿]/g, "") : undefined;
  return clean && Object.prototype.hasOwnProperty.call(headingSizeClasses, clean) ? (clean as Exclude<HeadingSize, "normal">) : undefined;
}
