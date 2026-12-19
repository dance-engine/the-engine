import "server-only";

import { createClient } from "next-sanity";
import type { SanityProjectConfig } from "./projects";

// Slug of the Sanity page shown at "/" when an organisation has single_page_site enabled.
export const HOME_PAGE_SLUG = "home";

export type PortableTextBlock = {
  _key: string;
  _type: "block";
  children?: Array<{
    _key: string;
    _type: "span";
    text: string;
    marks?: string[];
  }>;
  markDefs?: Array<Record<string, unknown>>;
  style?: string;
};

// A text field that is plain text now and may later become rich text (blockContent) in the schema.
// Render it with themes/PlainOrRichText, which handles both.
export type PlainOrRichTextValue = string | PortableTextBlock[];

type SanityImage = {
  _type?: "image";
  alt?: string;
  asset?: { _ref?: string; url?: string };
  crop?: { top: number; bottom: number; left: number; right: number };
  hotspot?: { x: number; y: number; height: number; width: number };
};

// "eyebrow" is the optional "Label above heading" (see themes/Eyebrow.tsx).
export type GridSectionItem =
  | { _key: string; _type: "heroSection"; eyebrow?: string; buttons?: Array<SectionButton | null>; heading?: string; headingSize?: string; body?: PlainOrRichTextValue; image?: SanityImage; featureImage?: SanityImage; featureImagePosition?: "left" | "right" }
  | { _key: string; _type: "richTextSection"; eyebrow?: string; heading?: string; headingSize?: string; body?: PortableTextBlock[]; buttons?: Array<SectionButton | null> }
  | { _key: string; _type: "imageTextSection"; eyebrow?: string; heading?: string; headingSize?: string; body?: PortableTextBlock[]; buttons?: Array<SectionButton | null>; image?: SanityImage; videoUrl?: string; imageHref?: string; imageAspectRatio?: "original" | "1:1" | "9:16" | "16:9" | "3:1" | "4:3"; imagePosition?: "left" | "right" | "above" | "below"; imageWidth?: "1/3" | "1/2" | "2/3"; verticalAlignment?: "top" | "center"; imageBreakOut?: boolean; background?: string }
  | { _key: string; _type: "imageSection"; image?: SanityImage; aspectRatio?: "original" | "1:1" | "9:16" | "16:9" | "3:1" | "4:3"; href?: string }
  | { _key: string; _type: "callToActionSection"; eyebrow?: string; heading?: string; headingSize?: string; body?: PlainOrRichTextValue; label?: string; href?: string; secondaryLabel?: string; secondaryHref?: string }
  | { _key: string; _type: "threeColumnCalloutSection"; eyebrow?: string; heading?: string; headingSize?: string; body?: PortableTextBlock[]; label?: string; href?: string }
  | { _key: string; _type: "socialMediaSection"; heading?: string; headingSize?: string; body?: string; iconStyle?: "colour" | "monochrome" | "blackWhite"; profiles?: Array<SocialProfile | null> }
  | { _key: string; _type: "testimonialsSection"; heading?: string; headingSize?: string; body?: string; testimonials?: Array<Testimonial | null>; imageDisplay?: "name" | "card" | "hidden"; background?: string }
  | { _key: string; _type: "faqSection"; heading?: string; headingSize?: string; items?: Array<{ _key: string; question?: string; answer?: PlainOrRichTextValue }> }
  // "item" is the ksuid of one of the organisation's own items; the card's name, description and prices come from
  // Dance Engine. The heading and body are the section's own text, shown beside the card.
  | { _key: string; _type: "itemPurchaseSection"; item?: string; eyebrow?: string; heading?: string; headingSize?: string; body?: PlainOrRichTextValue; cardPosition?: "left" | "right"; buttonLabel?: string }
  // A third-party embed: pasted embed code (run in an isolated frame) or a web address shown in a frame.
  | { _key: string; _type: "embedSection"; eyebrow?: string; heading?: string; headingSize?: string; body?: PortableTextBlock[]; embedType?: "code" | "url"; code?: string; url?: string; height?: number; width?: "narrow" | "wide"; background?: string }
  // A countdown to countdownTo (an ISO date-time). "between" draws it as a card straddling the join between the
  // sections above and below; in a grid or sidebar it is always a band.
  | { _key: string; _type: "countdownSection"; eyebrow?: string; heading?: string; headingSize?: string; body?: PlainOrRichTextValue; countdownTo?: string; countdownLabel?: string; showSeconds?: boolean; finishedText?: string; placement?: "band" | "between"; buttons?: Array<SectionButton | null>; background?: string };

// Sections without a colour of their own also carry an optional "background" (one of the org's theme colours),
// applied by SanityPage around the section; see sectionBackground in components/content/themes/shared.ts.

export type PageSection =
  | GridSectionItem
  | { _key: string; _type: "menuSection"; items?: MenuLinkItem[] }
  | { _key: string; _type: "menuJumpSection"; title?: string; showTitle?: boolean; anchor?: { current?: string } }
  | { _key: string; _type: "eventListSection"; heading?: string; headingSize?: string; body?: PlainOrRichTextValue }
  | { _key: string; _type: "logoCarouselSection"; heading?: string; headingSize?: string; logos?: Array<Logo | null>; width?: "full" | "contained"; motion?: "scroll" | "static" }
  | { _key: string; _type: "sectionGrid"; eyebrow?: string; heading?: string; headingSize?: string; body?: string; maxColumns?: 2 | 3 | 4 | 5; cards?: boolean; items?: GridSectionItem[] }
  // Two columns of sections: main (two thirds) and sidebar (one third), with the sidebar on either side.
  | { _key: string; _type: "sidebarSection"; sidebarPosition?: "left" | "right"; main?: GridSectionItem[] | null; sidebar?: GridSectionItem[] | null };

/** One button in a section's "Buttons" (hero, text, image and text). */
export type SectionButton = {
  _key: string;
  label?: string;
  href?: string;
  style?: "primary" | "secondary";
};

export type MenuLinkItem = {
  _key: string;
  label?: string;
  button?: boolean;
  linkType?: "jump" | "url";
  jump?: string;
  url?: string;
};

export type SocialProfile = {
  _id: string;
  platform: "facebook" | "instagram" | "tiktok" | "youtube" | "linkedin" | "x" | "other";
  label: string;
  url: string;
  showInFooter?: boolean;
};

export type Testimonial = {
  _id: string;
  name: string;
  showName?: boolean;
  link?: string;
  image?: SanityImage;
  quote?: PortableTextBlock[];
};

export type Logo = {
  _id: string;
  name: string;
  link?: string;
  image?: SanityImage;
};

export type SanityContentPage = {
  _id: string;
  title: string;
  slug: string;
  seoDescription?: string;
  sections?: PageSection[];
};

export type SanityMenuLink = {
  _key: string;
  title: string;
  href: string;
  /** Full http(s) address: opened in a new tab. */
  external: boolean;
  /** "Show as a button": the theme draws it as a button in the header. */
  button: boolean;
};

export type SanityNavigationPage = {
  _id: string;
  title: string;
  slug: string;
};

// Image fields with the asset URL, so images render without a second lookup.
const imageProjection = `{
  _type,
  alt,
  crop,
  hotspot,
  asset{
    _ref,
    "url": @->url
  }
}`;

// One section's fields, with its referenced social profiles, testimonials and logos pulled in and image URLs added.
const sectionFields = `
  ...,
  profiles[]-> {
    _id,
    platform,
    label,
    url,
    showInFooter
  },
  testimonials[]-> {
    _id,
    name,
    showName,
    link,
    quote,
    image${imageProjection}
  },
  logos[]-> {
    _id,
    name,
    link,
    image${imageProjection}
  },
  image${imageProjection},
  featureImage${imageProjection}
`;
const sectionProjection = `{${sectionFields}}`;

// Sections that hold other sections: a section grid's items and a sidebar's two columns.
// Each nested section gets the same treatment as a top-level one.
const pageQuery = `*[
  _type == "page" &&
  slug.current == $slug
][0]{
  _id,
  title,
  "slug": slug.current,
  seoDescription,
  sections[]{
    ${sectionFields},
    items[]${sectionProjection},
    main[]${sectionProjection},
    sidebar[]${sectionProjection}
  }
}`;

const navigationQuery = `*[
  _type == "page" &&
  defined(slug.current) &&
  count(string::split(slug.current, "/")) == 1
] | order(title asc){
  _id,
  title,
  "slug": slug.current
}`;

const menuQuery = `*[
  _type == "page" &&
  slug.current == $slug
][0].sections[_type == "menuSection"][0].items[]{
  _key,
  label,
  linkType,
  jump,
  url,
  button
}`;

function createPublishedClient(project: SanityProjectConfig) {
  return createClient({
    projectId: project.projectId,
    dataset: project.dataset,
    apiVersion: "2026-08-01",
    useCdn: process.env.NODE_ENV !== "development",
    perspective: "published",
  });
}

const publishedContentRevalidate = process.env.NODE_ENV === "development" ? 0 : 60;

export async function getPublishedContentPage(
  project: SanityProjectConfig,
  slug: string,
): Promise<SanityContentPage | null> {
  const client = createPublishedClient(project);

  return client.fetch<SanityContentPage | null>(pageQuery, { slug }, {
    next: {
      revalidate: publishedContentRevalidate,
      tags: [`sanity-page:${project.projectId}:${slug}`],
    },
  });
}

export async function getPreviewContentPage(
  project: SanityProjectConfig,
  slug: string,
  token: string,
  studioUrl: string,
): Promise<SanityContentPage | null> {
  const client = createClient({
    projectId: project.projectId,
    dataset: project.dataset,
    apiVersion: "2026-08-01",
    useCdn: false,
    perspective: "drafts",
    token,
    stega: {
      enabled: true,
      studioUrl,
    },
  });

  return client.fetch<SanityContentPage | null>(
    pageQuery,
    { slug },
    { cache: "no-store" },
  );
}

export async function getPublishedNavigationPages(
  project: SanityProjectConfig,
): Promise<SanityNavigationPage[]> {
  return createPublishedClient(project).fetch<SanityNavigationPage[]>(
    navigationQuery,
    {},
    {
      next: {
        revalidate: publishedContentRevalidate,
        tags: [`sanity-navigation:${project.projectId}`],
      },
    },
  );
}

// Links from the first Menu section on one page, in order; used as the menu for single-page sites.
// Incomplete links (no label, or no target) are skipped.
export async function getPublishedMenu(
  project: SanityProjectConfig,
  slug: string,
): Promise<SanityMenuLink[]> {
  const items = await createPublishedClient(project).fetch<MenuLinkItem[] | null>(
    menuQuery,
    { slug },
    {
      next: {
        revalidate: publishedContentRevalidate,
        tags: [`sanity-page:${project.projectId}:${slug}`],
      },
    },
  );
  return (items || []).flatMap((item): SanityMenuLink[] => {
    if (!item?.label) return [];
    if (item.linkType === "url") {
      return item.url
        ? [{ _key: item._key, title: item.label, href: item.url, external: /^https?:\/\//i.test(item.url), button: Boolean(item.button) }]
        : [];
    }
    return item.jump
      ? [{ _key: item._key, title: item.label, href: `/#${item.jump}`, external: false, button: Boolean(item.button) }]
      : [];
  });
}
