import { defineArrayMember, defineField, defineType } from "sanity";
import { MenuJumpSelectInput } from "./MenuJumpSelectInput";
import { HelpTooltipBooleanInput } from "./HelpTooltipBooleanInput";
import { ItemPickerInput } from "./ItemPickerInput";
import { convertPlainTextFields } from "./PlainTextToBlocksInput";
import { videoEmbedUrl } from "@dance-engine/utils/video-embed";
import { BulbOutlineIcon, ClockIcon, CodeIcon, ImagesIcon, TagIcon, CalendarIcon, CogIcon, LinkIcon, MenuIcon, SplitVerticalIcon, CommentIcon, HelpCircleIcon, HomeIcon, ImageIcon, LaunchIcon, ShareIcon, SplitHorizontalIcon, TextIcon, ThLargeIcon } from "@sanity/icons";

// "Background colour" for sections that have no colour of their own: one of the org's theme colours
// (core app → Settings → Theme), or left empty for the theme's usual look. Text colours follow automatically.
const backgroundField = () =>
  defineField({
    name: "background",
    title: "Background colour",
    description: "Optional. Uses the organisation's theme colours; text switches to stay readable.",
    type: "string",
    options: {
      list: [
        // Stored values keep their pre-palette names so existing pages don't change: background light is the
        // page colour, background dark the main section, surface light the card, surface dark the alternate section.
        { title: "Primary", value: "primary" },
        { title: "Secondary", value: "secondary" },
        { title: "Accent", value: "accent" },
        { title: "Page", value: "backgroundLight" },
        { title: "Card", value: "surfaceLight" },
        { title: "Main section", value: "backgroundDark" },
        { title: "Alternate section", value: "surfaceDark" },
      ],
    },
  });

// "Heading size" for any section with a heading: scales the theme's own heading size up, so it works in every theme.
const headingSizeField = () =>
  defineField({
    name: "headingSize",
    title: "Heading size",
    type: "string",
    initialValue: "normal",
    options: {
      layout: "radio",
      direction: "horizontal",
      list: [
        { title: "Normal", value: "normal" },
        { title: "Big", value: "big" },
        { title: "Massive", value: "massive" },
      ],
    },
  });

// "Label above heading": a short line shown small above a section's heading. Every theme shows it in its own style.
const eyebrowField = () =>
  defineField({
    name: "eyebrow",
    title: "Label above heading",
    description: "Optional. A few words shown small above the heading, e.g. \"Meet the teachers\".",
    type: "string",
  });

// One button in a section's "Buttons" (hero, text, image and text). "Secondary" is the quieter outline style, for a
// second, less important action. Named heroButton because it started on the hero; the name is stored with each
// button, so it stays.
const heroButton = defineType({
  name: "heroButton",
  title: "Button",
  type: "object",
  icon: LaunchIcon,
  fields: [
    defineField({ name: "label", title: "Label", type: "string", validation: (rule) => rule.required() }),
    defineField({
      name: "href",
      title: "Link",
      description: "A web address, a page on this site (/events), a menu jump on this page (#classes), or mailto:/tel:.",
      type: "url",
      validation: (rule) => rule.required().uri({ allowRelative: true, scheme: ["http", "https", "mailto", "tel"] }),
    }),
    defineField({
      name: "style",
      title: "Style",
      type: "string",
      initialValue: "primary",
      options: {
        layout: "radio",
        direction: "horizontal",
        list: [
          { title: "Primary", value: "primary" },
          { title: "Secondary", value: "secondary" },
        ],
      },
    }),
  ],
  preview: {
    select: { title: "label", href: "href", style: "style" },
    prepare: ({ title, href, style }) => ({
      title: title || "Untitled button",
      subtitle: `${style === "secondary" ? "Secondary" : "Primary"} · ${href || "No link yet"}`,
    }),
  },
});

// "Buttons": up to two, shown under the section's text. Put in a collapsible "Call to action" group where the
// section passes fieldset: "callToAction" (and declares that fieldset).
const buttonsField = (options: { fieldset?: string } = {}) =>
  defineField({
    name: "buttons",
    title: "Buttons",
    description: "Optional. Up to two, shown under the text.",
    type: "array",
    of: [defineArrayMember({ type: "heroButton" })],
    validation: (rule) => rule.max(2),
    ...options,
  });

// The collapsible group the buttons sit in on text sections.
const callToActionFieldset = { name: "callToAction", title: "Call to action", options: { collapsible: true, collapsed: true } };

const blockContent = defineType({
  name: "blockContent",
  title: "Content",
  type: "array",
  of: [defineArrayMember({ type: "block" })],
});

const heroSection = defineType({
  name: "heroSection",
  title: "Hero",
  type: "object",
  icon: HomeIcon,
  fields: [
    eyebrowField(),
    defineField({ name: "heading", title: "Heading", type: "string" }),
    headingSizeField(),
    defineField({ name: "body", title: "Introduction", type: "text", rows: 3 }),
    buttonsField(),
    defineField({ name: "image", title: "Background image", type: "image", options: { hotspot: true } }),
    defineField({
      name: "featureImage",
      title: "Feature image",
      description: "Optional, e.g. a logo or photo. Most themes show it beside the heading and introduction (above them on phones); some always show it above the heading.",
      type: "image",
      options: { hotspot: true },
      fields: [defineField({ name: "alt", title: "Alt text", description: "Describe the image for people who can't see it.", type: "string" })],
    }),
    defineField({
      name: "featureImagePosition",
      title: "Feature image position",
      description: "Which side of the text the feature image goes, in themes that show it beside the text.",
      type: "string",
      initialValue: "right",
      options: { layout: "radio", list: [{ title: "Left", value: "left" }, { title: "Right", value: "right" }] },
      hidden: ({ parent }) => !parent?.featureImage,
    }),
  ],
  preview: { select: { title: "heading", media: "image" }, prepare: ({ title, media }) => ({ title: title || "Untitled hero", subtitle: "Hero", media }) },
});

const richTextSection = defineType({
  name: "richTextSection",
  title: "Text",
  type: "object",
  icon: TextIcon,
  fieldsets: [callToActionFieldset],
  fields: [
    eyebrowField(),
    defineField({ name: "heading", title: "Heading", type: "string" }),
    headingSizeField(),
    defineField({ name: "body", title: "Body", type: "blockContent" }),
    buttonsField({ fieldset: "callToAction" }),
    backgroundField(),
  ],
  preview: { select: { title: "heading" }, prepare: ({ title }) => ({ title: title || "Untitled text section", subtitle: "Text" }) },
});

// Image above or below the text: full width and stacked, so the side-by-side options (width, text alignment) don't apply.
function isStackedImagePosition(parent: unknown) {
  const position = (parent as { imagePosition?: string } | undefined)?.imagePosition;
  return position === "above" || position === "below";
}

const imageTextSection = defineType({
  name: "imageTextSection",
  title: "Image and text",
  type: "object",
  icon: SplitHorizontalIcon,
  fieldsets: [callToActionFieldset],
  fields: [
    eyebrowField(),
    defineField({ name: "heading", title: "Heading", type: "string" }),
    headingSizeField(),
    defineField({ name: "body", title: "Body", type: "blockContent" }),
    buttonsField({ fieldset: "callToAction" }),
    defineField({ name: "image", title: "Image", type: "image", options: { hotspot: true } }),
    defineField({
      name: "videoUrl",
      title: "Video",
      description: "Optional. A YouTube or Vimeo address. The video is shown in place of the image, in widescreen.",
      type: "url",
      validation: (rule) =>
        rule.uri({ scheme: ["http", "https"] }).custom((value) =>
          !value || videoEmbedUrl(value) ? true : "Use a YouTube or Vimeo video address, e.g. https://www.youtube.com/watch?v=…",
        ),
    }),
    defineField({
      name: "imageHref",
      title: "Image link",
      description: "Optional. Opens this address when the image is selected.",
      type: "url",
      validation: (rule) =>
        rule.uri({
          allowRelative: true,
          scheme: ["http", "https", "mailto", "tel"],
        }),
    }),
    defineField({
      name: "imageAspectRatio",
      title: "Image aspect ratio",
      type: "string",
      options: {
        list: [
          { title: "Original", value: "original" },
          { title: "Square (1:1)", value: "1:1" },
          { title: "Portrait (9:16)", value: "9:16" },
          { title: "Widescreen (16:9)", value: "16:9" },
          { title: "Panorama (3:1)", value: "3:1" },
          { title: "Landscape (4:3)", value: "4:3" },
        ],
      },
      initialValue: "original",
    }),
    defineField({
      name: "imagePosition",
      title: "Image position",
      description: "Above or below makes the image full width, with the text stacked with it.",
      type: "string",
      initialValue: "left",
      options: {
        layout: "radio",
        direction: "horizontal",
        list: [
          { title: "Left", value: "left" },
          { title: "Right", value: "right" },
          { title: "Above the text", value: "above" },
          { title: "Below the text", value: "below" },
        ],
      },
    }),
    defineField({
      name: "imageWidth",
      title: "Image width",
      description: "How much of the row the image takes on larger screens; the text gets the rest. On phones the image and text stack.",
      type: "string",
      hidden: ({ parent }) => isStackedImagePosition(parent),
      options: {
        layout: "radio",
        list: [
          { title: "One third", value: "1/3" },
          { title: "Half", value: "1/2" },
          { title: "Two thirds", value: "2/3" },
        ],
      },
      initialValue: "1/2",
    }),
    defineField({
      name: "verticalAlignment",
      title: "Text alignment",
      description: "Where the text sits next to the image on larger screens: level with the top of the image, or centred on it. On phones the image and text stack.",
      type: "string",
      hidden: ({ parent }) => isStackedImagePosition(parent),
      options: {
        layout: "radio",
        direction: "horizontal",
        list: [
          { title: "Top", value: "top" },
          { title: "Centred", value: "center" },
        ],
      },
      initialValue: "top",
    }),
    defineField({
      name: "imageBreakOut",
      title: "Break out of box",
      type: "boolean",
      description:
        "Lets the image stick out of the coloured band. Above or below the text: out of that edge. Left or right: out of the top, or with the text centred, out of the top and bottom when the image is taller than the text.",
      initialValue: false,
      // The explanation is long, so it sits behind a (?) icon beside the title.
      components: { input: HelpTooltipBooleanInput },
      // Only on a coloured background, where there's a band to break out of.
      hidden: ({ parent }) => !(parent as { background?: string } | undefined)?.background,
    }),
    backgroundField(),
  ],
  preview: { select: { title: "heading", media: "image" }, prepare: ({ title, media }) => ({ title: title || "Untitled image section", subtitle: "Image and text", media }) },
});

const imageSection = defineType({
  name: "imageSection",
  title: "Image",
  type: "object",
  icon: ImageIcon,
  fields: [
    defineField({
      name: "image",
      title: "Image",
      type: "image",
      options: { hotspot: true },
      fields: [
        defineField({
          name: "alt",
          title: "Alternative text",
          description: "Describe the image for people who cannot see it.",
          type: "string",
          validation: (rule) => rule.required(),
        }),
      ],
      validation: (rule) => rule.required(),
    }),
    defineField({
      name: "aspectRatio",
      title: "Aspect ratio",
      type: "string",
      initialValue: "original",
      options: {
        list: [
          { title: "Original", value: "original" },
          { title: "Square (1:1)", value: "1:1" },
          { title: "Portrait (9:16)", value: "9:16" },
          { title: "Widescreen (16:9)", value: "16:9" },
          { title: "Panorama (3:1)", value: "3:1" },
          { title: "Landscape (4:3)", value: "4:3" },
        ],
      },
    }),
    defineField({
      name: "href",
      title: "Image link",
      description: "Optional. Opens this address when the image is selected.",
      type: "url",
      validation: (rule) => rule.uri({
        allowRelative: true,
        scheme: ["http", "https", "mailto", "tel"],
      }),
    }),
    backgroundField(),
  ],
  preview: {
    select: { title: "image.alt", media: "image" },
    prepare: ({ title, media }) => ({
      title: title || "Image",
      subtitle: "Image",
      media,
    }),
  },
});

const callToActionSection = defineType({
  name: "callToActionSection",
  title: "Call to action",
  type: "object",
  icon: LaunchIcon,
  fields: [
    eyebrowField(),
    defineField({ name: "heading", title: "Heading", type: "string" }),
    headingSizeField(),
    defineField({ name: "body", title: "Body", type: "text", rows: 3 }),
    defineField({ name: "label", title: "Button label", type: "string" }),
    defineField({ name: "href", title: "Button link", type: "url", validation: (rule) => rule.uri({ allowRelative: true, scheme: ["http", "https", "mailto", "tel"] }) }),
    defineField({
      name: "secondaryLabel",
      title: "Second link label",
      description: "Optional. A quieter text link shown with the button, e.g. \"Open location in Maps\".",
      type: "string",
    }),
    defineField({
      name: "secondaryHref",
      title: "Second link",
      type: "url",
      hidden: ({ parent }) => !(parent as { secondaryLabel?: string } | undefined)?.secondaryLabel,
      validation: (rule) => rule.uri({ allowRelative: true, scheme: ["http", "https", "mailto", "tel"] }),
    }),
  ],
  preview: { select: { title: "heading", subtitle: "label" }, prepare: ({ title, subtitle }) => ({ title: title || "Untitled call to action", subtitle: subtitle ? `Button: ${subtitle}` : "Call to action" }) },
});

const threeColumnCalloutSection = defineType({
  name: "threeColumnCalloutSection",
  title: "Three column callout",
  type: "object",
  icon: BulbOutlineIcon,
  fields: [
    eyebrowField(),
    defineField({
      name: "heading",
      title: "Heading",
      description: "Keep this short so it works as a bold visual statement.",
      type: "string",
      validation: (rule) => rule.required(),
    }),
    headingSizeField(),
    defineField({ name: "body", title: "Body", type: "blockContent" }),
    defineField({ name: "label", title: "Button label", type: "string" }),
    defineField({
      name: "href",
      title: "Button link",
      type: "url",
      validation: (rule) =>
        rule.uri({
          allowRelative: true,
          scheme: ["http", "https", "mailto", "tel"],
        }),
    }),
  ],
  preview: {
    select: { title: "heading", subtitle: "label" },
    prepare: ({ title, subtitle }) => ({
      title: title || "Untitled three column callout",
      subtitle: subtitle ? `Button: ${subtitle}` : "Three column callout",
    }),
  },
});

const socialProfile = defineType({
  name: "socialProfile",
  title: "Social profile",
  type: "document",
  fields: [
    defineField({
      name: "platform",
      title: "Platform",
      type: "string",
      options: {
        list: [
          { title: "Facebook", value: "facebook" },
          { title: "Instagram", value: "instagram" },
          { title: "TikTok", value: "tiktok" },
          { title: "YouTube", value: "youtube" },
          { title: "LinkedIn", value: "linkedin" },
          { title: "X / Twitter", value: "x" },
          { title: "Other", value: "other" },
        ],
      },
      validation: (rule) => rule.required(),
    }),
    defineField({
      name: "label",
      title: "Display name",
      description: "For example, @danceengine or Dance Engine on YouTube.",
      type: "string",
      validation: (rule) => rule.required(),
    }),
    defineField({
      name: "url",
      title: "Profile address",
      type: "url",
      validation: (rule) => rule.required().uri({ scheme: ["http", "https"] }),
    }),
    defineField({
      name: "showInFooter",
      title: "Show in footer",
      type: "boolean",
      initialValue: true,
    }),
  ],
  preview: {
    select: { title: "label", subtitle: "platform" },
    prepare: ({ title, subtitle }) => ({
      title: title || "Untitled social profile",
      subtitle: subtitle || "Social profile",
    }),
  },
});

const socialMediaSection = defineType({
  name: "socialMediaSection",
  title: "Social media",
  type: "object",
  icon: ShareIcon,
  fields: [
    defineField({ name: "heading", title: "Heading", type: "string" }),
    headingSizeField(),
    defineField({ name: "body", title: "Introduction", type: "text", rows: 3 }),
    defineField({
      name: "iconStyle",
      title: "Icon style",
      type: "string",
      initialValue: "colour",
      options: {
        layout: "radio",
        list: [
          { title: "Colour", value: "colour" },
          { title: "Monochrome", value: "monochrome" },
          { title: "Black and white", value: "blackWhite" },
        ],
      },
    }),
    defineField({
      name: "profiles",
      title: "Profiles to show",
      type: "array",
      of: [
        defineArrayMember({
          type: "reference",
          to: [{ type: "socialProfile" }],
          weak: true,
        }),
      ],
      validation: (rule) => rule.unique(),
    }),
    backgroundField(),
  ],
  preview: {
    select: { title: "heading", profiles: "profiles" },
    prepare: ({ title, profiles }) => ({
      title: title || "Follow us",
      subtitle: `${Array.isArray(profiles) ? profiles.length : 0} profile${Array.isArray(profiles) && profiles.length === 1 ? "" : "s"}`,
    }),
  },
});

const testimonial = defineType({
  name: "testimonial",
  title: "Testimonial",
  type: "document",
  fields: [
    defineField({
      name: "name",
      title: "Name",
      type: "string",
      validation: (rule) => rule.required(),
    }),
    defineField({
      name: "showName",
      title: "Show name",
      description: "Show the name beneath the testimonial on the website.",
      type: "boolean",
      initialValue: true,
    }),
    defineField({
      name: "link",
      title: "Link",
      description: "Optional link for the person or organisation.",
      type: "url",
      validation: (rule) => rule.uri({ scheme: ["http", "https"] }),
    }),
    defineField({
      name: "image",
      title: "Image",
      type: "image",
      options: { hotspot: true },
    }),
    defineField({
      name: "quote",
      title: "Testimonial",
      description: "What they said. Make any part bold to highlight it on the website.",
      type: "blockContent",
      validation: (rule) => rule.required(),
    }),
  ],
  preview: {
    select: { title: "name", quote: "quote", media: "image" },
    prepare: ({ title, quote, media }) => ({
      title: title || "Unnamed testimonial",
      // The testimonial's first paragraph.
      subtitle: (Array.isArray(quote) ? quote : [])
        .find((block) => block?._type === "block")
        ?.children?.map((child: { text?: string }) => child.text || "")
        .join("") || "Testimonial",
      media,
    }),
  },
});

const testimonialsSection = defineType({
  name: "testimonialsSection",
  title: "Testimonials",
  type: "object",
  icon: CommentIcon,
  fields: [
    defineField({ name: "heading", title: "Heading", type: "string" }),
    headingSizeField(),
    defineField({ name: "body", title: "Introduction", type: "text", rows: 3 }),
    defineField({
      name: "testimonials",
      title: "Testimonials to show",
      type: "array",
      of: [defineArrayMember({ type: "reference", to: [{ type: "testimonial" }], weak: true })],
      validation: (rule) => rule.unique(),
    }),
    defineField({
      name: "imageDisplay",
      title: "Photo",
      description: "How each testimonial's photo is shown, for testimonials that have one.",
      type: "string",
      initialValue: "card",
      options: {
        layout: "radio",
        list: [
          { title: "In the card: beside the text when there's room, otherwise above it", value: "card" },
          { title: "Small, with the name", value: "name" },
          { title: "Hidden", value: "hidden" },
        ],
      },
    }),
    backgroundField(),
  ],
  preview: {
    select: { title: "heading", testimonials: "testimonials" },
    prepare: ({ title, testimonials }) => ({
      title: title || "Testimonials",
      subtitle: `${Array.isArray(testimonials) ? testimonials.length : 0} testimonial${Array.isArray(testimonials) && testimonials.length === 1 ? "" : "s"}`,
    }),
  },
});

const logo = defineType({
  name: "logo",
  title: "Logo",
  type: "document",
  icon: TagIcon,
  fields: [
    defineField({
      name: "name",
      title: "Name",
      description: "Who the logo belongs to. Used to find it in lists and as its description for screen readers.",
      type: "string",
      validation: (rule) => rule.required(),
    }),
    defineField({
      name: "image",
      title: "Logo",
      description: "A transparent PNG or SVG works best.",
      type: "image",
      validation: (rule) => rule.required(),
    }),
    defineField({
      name: "link",
      title: "Link",
      description: "Optional. Use a path such as /about for pages on this site, or a full address (https://…) for other sites, which opens in a new tab.",
      type: "url",
      validation: (rule) => rule.uri({ allowRelative: true, scheme: ["http", "https"] }),
    }),
  ],
  preview: {
    select: { title: "name", subtitle: "link", media: "image" },
    prepare: ({ title, subtitle, media }) => ({
      title: title || "Unnamed logo",
      subtitle: subtitle || "No link",
      media,
    }),
  },
});

const logoCarouselSection = defineType({
  name: "logoCarouselSection",
  title: "Logo carousel",
  type: "object",
  icon: ImagesIcon,
  fields: [
    defineField({
      name: "heading",
      title: "Heading",
      description: "Optional. For example, “Used by” or “Our partners”.",
      type: "string",
    }),
    headingSizeField(),
    defineField({
      name: "logos",
      title: "Logos to show",
      description: "Logos are shared, so a change to one updates every page that shows it.",
      type: "array",
      of: [defineArrayMember({ type: "reference", to: [{ type: "logo" }], weak: true })],
      validation: (rule) => rule.unique(),
    }),
    defineField({
      name: "width",
      title: "Width",
      type: "string",
      initialValue: "full",
      options: {
        layout: "radio",
        direction: "horizontal",
        list: [
          { title: "Full width", value: "full" },
          { title: "Contained", value: "contained" },
        ],
      },
    }),
    defineField({
      name: "motion",
      title: "Display",
      type: "string",
      initialValue: "scroll",
      options: {
        layout: "radio",
        direction: "horizontal",
        list: [
          { title: "Scrolling", value: "scroll" },
          { title: "Still row", value: "static" },
        ],
      },
    }),
    backgroundField(),
  ],
  preview: {
    select: { title: "heading", logos: "logos" },
    prepare: ({ title, logos }) => ({
      title: title || "Logo carousel",
      subtitle: `${Array.isArray(logos) ? logos.length : 0} logo${Array.isArray(logos) && logos.length === 1 ? "" : "s"}`,
    }),
  },
});

const sectionGrid = defineType({
  name: "sectionGrid",
  title: "Section grid",
  type: "object",
  icon: ThLargeIcon,
  fields: [
    eyebrowField(),
    defineField({ name: "heading", title: "Heading", type: "string" }),
    headingSizeField(),
    defineField({ name: "body", title: "Introduction", type: "text", rows: 3 }),
    defineField({
      name: "maxColumns",
      title: "Maximum columns",
      description: "The grid automatically uses fewer columns on narrower screens.",
      type: "number",
      initialValue: 3,
      options: {
        layout: "radio",
        list: [
          { title: "2", value: 2 },
          { title: "3", value: 3 },
          { title: "4", value: 4 },
          { title: "5", value: 5 },
        ],
      },
      validation: (rule) => rule.required(),
    }),
    defineField({
      name: "cards",
      title: "Show as cards",
      description: "Puts each section in the grid in its own card, with rounded corners and an outline.",
      type: "boolean",
      initialValue: false,
    }),
    defineField({
      name: "items",
      title: "Sections",
      description: "Add and reorder sections within the grid.",
      type: "array",
      of: [
        defineArrayMember({ type: "heroSection" }),
        defineArrayMember({ type: "richTextSection" }),
        defineArrayMember({ type: "imageTextSection" }),
        defineArrayMember({ type: "imageSection" }),
        defineArrayMember({ type: "callToActionSection" }),
        defineArrayMember({ type: "threeColumnCalloutSection" }),
        defineArrayMember({ type: "socialMediaSection" }),
        defineArrayMember({ type: "testimonialsSection" }),
        defineArrayMember({ type: "faqSection" }),
        defineArrayMember({ type: "itemPurchaseSection" }),
        defineArrayMember({ type: "embedSection" }),
        defineArrayMember({ type: "countdownSection" }),
      ],
    }),
    backgroundField(),
  ],
  preview: {
    select: { title: "heading", items: "items", maxColumns: "maxColumns" },
    prepare: ({ title, items, maxColumns }) => ({
      title: title || "Section grid",
      subtitle: `${Array.isArray(items) ? items.length : 0} section${Array.isArray(items) && items.length === 1 ? "" : "s"}, up to ${maxColumns || 3} columns`,
    }),
  },
});

// The sections that can go inside a sidebar's columns: the same ones a section grid takes.
const columnSectionMembers = () => [
  defineArrayMember({ type: "heroSection" }),
  defineArrayMember({ type: "richTextSection" }),
  defineArrayMember({ type: "imageTextSection" }),
  defineArrayMember({ type: "imageSection" }),
  defineArrayMember({ type: "callToActionSection" }),
  defineArrayMember({ type: "threeColumnCalloutSection" }),
  defineArrayMember({ type: "socialMediaSection" }),
  defineArrayMember({ type: "testimonialsSection" }),
  defineArrayMember({ type: "faqSection" }),
  defineArrayMember({ type: "itemPurchaseSection" }),
  defineArrayMember({ type: "embedSection" }),
  defineArrayMember({ type: "countdownSection" }),
];

const sectionCount = (sections: unknown) => {
  const count = Array.isArray(sections) ? sections.length : 0;
  return `${count} section${count === 1 ? "" : "s"}`;
};

const sidebarSection = defineType({
  name: "sidebarSection",
  title: "Sidebar",
  type: "object",
  icon: SplitVerticalIcon,
  fields: [
    defineField({
      name: "sidebarPosition",
      title: "Sidebar side",
      description: "The sidebar takes a third of the width and the main column the other two thirds. On smaller screens they stack, main column first.",
      type: "string",
      initialValue: "right",
      options: {
        layout: "radio",
        direction: "horizontal",
        list: [
          { title: "Left", value: "left" },
          { title: "Right", value: "right" },
        ],
      },
    }),
    defineField({
      name: "main",
      title: "Main column",
      description: "Sections in the wider, two-thirds column.",
      type: "array",
      of: columnSectionMembers(),
    }),
    defineField({
      name: "sidebar",
      title: "Sidebar",
      description: "Sections in the narrower, one-third column.",
      type: "array",
      of: columnSectionMembers(),
    }),
    backgroundField(),
  ],
  preview: {
    select: { main: "main", sidebar: "sidebar", sidebarPosition: "sidebarPosition" },
    prepare: ({ main, sidebar, sidebarPosition }) => ({
      title: "Sidebar",
      subtitle: `Main: ${sectionCount(main)} · Sidebar (${sidebarPosition === "left" ? "left" : "right"}): ${sectionCount(sidebar)}`,
    }),
  },
});

const faqItem = defineType({
  name: "faqItem",
  title: "Question and answer",
  type: "object",
  fields: [
    defineField({ name: "question", title: "Question", type: "string", validation: (rule) => rule.required() }),
    defineField({ name: "answer", title: "Answer", type: "text", rows: 4, validation: (rule) => rule.required() }),
  ],
  preview: {
    select: { title: "question", subtitle: "answer" },
    prepare: ({ title, subtitle }) => ({
      title: title || "Untitled question",
      subtitle,
    }),
  },
});

const faqSection = defineType({
  name: "faqSection",
  title: "Frequently asked questions",
  type: "object",
  icon: HelpCircleIcon,
  fields: [
    defineField({ name: "heading", title: "Heading", type: "string" }),
    headingSizeField(),
    defineField({
      name: "items",
      title: "Questions",
      type: "array",
      of: [defineArrayMember({ type: "faqItem" })],
    }),
    backgroundField(),
  ],
  preview: {
    select: { title: "heading", items: "items" },
    prepare: ({ title, items }) => ({
      title: title || "Frequently asked questions",
      subtitle: `${Array.isArray(items) ? items.length : 0} question${Array.isArray(items) && items.length === 1 ? "" : "s"}`,
    }),
  },
});

type MenuJumpSectionValue = { _key?: string; anchor?: { current?: string } };

// Invisible #anchor on the page; a Menu section's links can point to it.
const menuJumpSection = defineType({
  name: "menuJumpSection",
  title: "Menu jump",
  type: "object",
  icon: LinkIcon,
  fields: [
    defineField({
      name: "title",
      title: "Title",
      type: "string",
      description: "Names this point on the page when you pick it in a Menu section link.",
      validation: (rule) => rule.required(),
    }),
    defineField({
      name: "showTitle",
      title: "Show title on page",
      type: "boolean",
      initialValue: false,
    }),
    defineField({
      name: "anchor",
      title: "Anchor",
      type: "slug",
      description: "The #link for this point on the page. Generate it from the title.",
      options: {
        source: (_document, context) => (context.parent as { title?: string } | undefined)?.title || "",
        // Anchors only need to be unique within their own page (checked below), not across documents.
        isUnique: () => true,
      },
      validation: (rule) =>
        rule.required().custom((value, context) => {
          const anchor = value?.current;
          if (!anchor) return true;
          if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(anchor)) {
            return "Use lowercase letters, numbers and dashes only";
          }

          const sections = (context.document?.sections || []) as MenuJumpSectionValue[];
          const ownKey = (context.parent as MenuJumpSectionValue | undefined)?._key;
          const duplicate = sections.some(
            (section) => section?._key !== ownKey && section?.anchor?.current === anchor,
          );
          return duplicate ? "Another menu jump on this page already uses this anchor" : true;
        }),
    }),
    backgroundField(),
  ],
  preview: {
    select: { title: "title", anchor: "anchor.current", showTitle: "showTitle" },
    prepare: ({ title, anchor, showTitle }) => ({
      title: `Menu jump: ${title || "Untitled"}`,
      subtitle: `${anchor ? `#${anchor}` : "No anchor yet"}${showTitle ? " · title shown" : " · hidden"}`,
    }),
  },
});

type MenuLinkValue = { linkType?: "jump" | "url"; jump?: string; url?: string };
type PageSectionValue = MenuJumpSectionValue & { _type?: string };

const menuLink = defineType({
  name: "menuLink",
  title: "Menu link",
  type: "object",
  fields: [
    defineField({ name: "label", title: "Label", type: "string", validation: (rule) => rule.required() }),
    defineField({
      name: "linkType",
      title: "Links to",
      type: "string",
      options: {
        list: [
          { title: "A menu jump on this page", value: "jump" },
          { title: "A web address", value: "url" },
        ],
        layout: "radio",
        direction: "horizontal",
      },
      initialValue: "jump",
      validation: (rule) => rule.required(),
    }),
    defineField({
      name: "jump",
      title: "Menu jump",
      type: "string",
      components: { input: MenuJumpSelectInput },
      hidden: ({ parent }) => (parent as MenuLinkValue | undefined)?.linkType !== "jump",
      validation: (rule) =>
        rule.custom((value, context) => {
          if ((context.parent as MenuLinkValue | undefined)?.linkType !== "jump") return true;
          if (!value) return "Choose a menu jump";
          const sections = (context.document?.sections || []) as PageSectionValue[];
          const exists = sections.some(
            (section) => section?._type === "menuJumpSection" && section.anchor?.current === value,
          );
          return exists ? true : "That menu jump is no longer on this page";
        }),
    }),
    defineField({
      name: "url",
      title: "Web address",
      description: "Full addresses (https://…) open in a new tab. Use a path such as /events for pages on this site.",
      type: "url",
      hidden: ({ parent }) => (parent as MenuLinkValue | undefined)?.linkType !== "url",
      validation: (rule) =>
        rule
          .uri({ allowRelative: true, scheme: ["http", "https", "mailto", "tel"] })
          .custom((value, context) =>
            (context.parent as MenuLinkValue | undefined)?.linkType === "url" && !value
              ? "Enter a web address"
              : true,
          ),
    }),
    defineField({
      name: "button",
      title: "Show as a button",
      description: "Makes this link stand out in the header, e.g. for \"Book now\" or \"Get in touch\".",
      type: "boolean",
      initialValue: false,
    }),
  ],
  preview: {
    select: { title: "label", linkType: "linkType", jump: "jump", url: "url", button: "button" },
    prepare: ({ title, linkType, jump, url, button }) => ({
      title: title || "Untitled link",
      subtitle: `${linkType === "url" ? url || "No address yet" : jump ? `#${jump}` : "No menu jump chosen"}${button ? " · button" : ""}`,
    }),
  },
});

// Not shown on the page: its links form the header menu on single-page sites.
const menuSection = defineType({
  name: "menuSection",
  title: "Menu",
  type: "object",
  icon: MenuIcon,
  fields: [
    defineField({
      name: "items",
      title: "Links",
      description: "Shown in the header menu in this order.",
      type: "array",
      of: [defineArrayMember({ type: "menuLink" })],
    }),
  ],
  validation: (rule) =>
    rule.custom((_value, context) => {
      const sections = (context.document?.sections || []) as PageSectionValue[];
      const menus = sections.filter((section) => section?._type === "menuSection").length;
      return menus > 1 ? "Only one Menu section is used per page (the first one)" : true;
    }).warning(),
  preview: {
    select: { items: "items" },
    prepare: ({ items }) => {
      const count = Array.isArray(items) ? items.length : 0;
      return { title: "Menu", subtitle: `${count} link${count === 1 ? "" : "s"} · header menu, not shown on the page` };
    },
  },
});

// Live events for the organisation, loaded from Dance Engine (not edited in Sanity).
const eventListSection = defineType({
  name: "eventListSection",
  title: "Events listing",
  type: "object",
  icon: CalendarIcon,
  fields: [
    defineField({ name: "heading", title: "Heading", type: "string" }),
    headingSizeField(),
    defineField({ name: "body", title: "Body", type: "text", rows: 3 }),
  ],
  preview: {
    select: { title: "heading" },
    prepare: ({ title }) => ({ title: title || "Events listing", subtitle: "Live events from Dance Engine" }),
  },
});

// One of the organisation's items (core → Items) as a purchase card, beside the section's own text to sell it.
// The card's name, description and prices come from Dance Engine; it offers a choice of price when the item has more than one.
const itemPurchaseSection = defineType({
  name: "itemPurchaseSection",
  title: "Item purchase",
  type: "object",
  icon: TagIcon,
  // Body was briefly plain text: any text saved then is converted to formatted text when the section is opened.
  components: { input: convertPlainTextFields(["body"]) },
  fields: [
    defineField({
      name: "item",
      title: "Item",
      description: "One of the organisation's items (Items in the Dance Engine menu). Event tickets aren't listed.",
      type: "string",
      components: { input: ItemPickerInput },
      validation: (rule) => rule.required(),
    }),
    eyebrowField(),
    defineField({ name: "heading", title: "Heading", type: "string" }),
    headingSizeField(),
    defineField({ name: "body", title: "Body", description: "Text beside the card to sell the item. Leave the heading and body empty to show the card on its own.", type: "blockContent" }),
    defineField({
      name: "cardPosition",
      title: "Card position",
      description: "Which side of the text the card goes on. On phones the card is always under the text.",
      type: "string",
      initialValue: "right",
      options: { layout: "radio", direction: "horizontal", list: [{ title: "Left", value: "left" }, { title: "Right", value: "right" }] },
    }),
    defineField({ name: "buttonLabel", title: "Button label", type: "string", initialValue: "Buy now" }),
    backgroundField(),
  ],
  preview: {
    select: { title: "heading", buttonLabel: "buttonLabel" },
    prepare: ({ title, buttonLabel }) => ({ title: title || "Item purchase", subtitle: `Purchase card${buttonLabel ? ` · ${buttonLabel}` : ""}` }),
  },
});

const embedSection = defineType({
  name: "embedSection",
  title: "Embed",
  type: "object",
  icon: CodeIcon,
  fields: [
    eyebrowField(),
    defineField({ name: "heading", title: "Heading", type: "string" }),
    headingSizeField(),
    defineField({ name: "body", title: "Introduction", type: "blockContent" }),
    defineField({
      name: "embedType",
      title: "What to embed",
      type: "string",
      initialValue: "code",
      options: {
        layout: "radio",
        list: [
          { title: "Embed code: paste the code a service gives you (e.g. Fillout's \"Standard\" embed)", value: "code" },
          { title: "Web address: show a page in a frame", value: "url" },
        ],
      },
    }),
    defineField({
      name: "code",
      title: "Embed code",
      description: "Paste the HTML exactly as given. It runs in its own frame, which grows to fit what it shows.",
      type: "text",
      rows: 8,
      hidden: ({ parent }) => parent?.embedType === "url",
      validation: (rule) => rule.custom((value, context) => {
        const parent = context.parent as { embedType?: string } | undefined;
        return parent?.embedType !== "url" && !value?.trim() ? "Paste the embed code." : true;
      }),
    }),
    defineField({
      name: "url",
      title: "Web address",
      description: "The page to show, e.g. a Fillout form's share link. Some sites don't allow being shown in a frame.",
      type: "url",
      hidden: ({ parent }) => parent?.embedType !== "url",
      validation: (rule) => rule.uri({ scheme: ["https"] }).custom((value, context) => {
        const parent = context.parent as { embedType?: string } | undefined;
        return parent?.embedType === "url" && !value ? "Add the web address." : true;
      }),
    }),
    defineField({
      name: "height",
      title: "Height (pixels)",
      description: "For a web address, how tall the frame is (600 if empty). For embed code, how tall it starts before it grows to fit.",
      type: "number",
      validation: (rule) => rule.min(100).max(5000).integer(),
    }),
    defineField({
      name: "width",
      title: "Width",
      type: "string",
      initialValue: "narrow",
      options: {
        layout: "radio",
        direction: "horizontal",
        list: [
          { title: "Narrow (suits forms)", value: "narrow" },
          { title: "Wide", value: "wide" },
        ],
      },
    }),
    backgroundField(),
  ],
  preview: {
    select: { title: "heading", embedType: "embedType", url: "url" },
    prepare: ({ title, embedType, url }) => ({
      title: title || "Embed",
      subtitle: embedType === "url" ? url || "Web address" : "Embed code",
    }),
  },
});

// A countdown to a date and time, ticking down in days, hours, minutes (and seconds). "Between sections" draws it
// as a card centred on the join between the sections above and below, half over each; on a phone, or as the first
// or last section, or inside a grid or sidebar, it sits in its own band.
const countdownSection = defineType({
  name: "countdownSection",
  title: "Countdown",
  type: "object",
  icon: ClockIcon,
  fieldsets: [callToActionFieldset],
  fields: [
    eyebrowField(),
    defineField({ name: "heading", title: "Heading", type: "string" }),
    headingSizeField(),
    defineField({ name: "body", title: "Introduction", type: "text", rows: 3 }),
    defineField({
      name: "countdownTo",
      title: "Count down to",
      description: "The date and time it reaches zero, in your own time zone.",
      type: "datetime",
      options: { timeStep: 15 },
      validation: (rule) => rule.required(),
    }),
    defineField({
      name: "countdownLabel",
      title: "What it counts down to",
      description: "Optional. Shown with the numbers, e.g. \"until early bird tickets end\".",
      type: "string",
    }),
    defineField({
      name: "showSeconds",
      title: "Show seconds",
      type: "boolean",
      initialValue: true,
    }),
    defineField({
      name: "finishedText",
      title: "When it reaches zero",
      description: "Optional. Shown in place of the numbers once the time has passed, e.g. \"We're live!\". Left empty, the numbers stay at zero.",
      type: "string",
    }),
    defineField({
      name: "placement",
      title: "Placement",
      type: "string",
      initialValue: "band",
      options: {
        layout: "radio",
        list: [
          { title: "In its own band", value: "band" },
          { title: "Between sections: a card centred on the join, half over the section above and half over the one below", value: "between" },
        ],
      },
    }),
    buttonsField({ fieldset: "callToAction" }),
    defineField({
      ...backgroundField(),
      description: "Optional. For \"Between sections\", the card's colour. Uses the organisation's theme colours; text switches to stay readable.",
    }),
  ],
  preview: {
    select: { title: "heading", countdownTo: "countdownTo", placement: "placement" },
    prepare: ({ title, countdownTo, placement }) => ({
      title: title || "Countdown",
      subtitle: `${countdownTo ? new Date(countdownTo).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" }) : "No date yet"}${placement === "between" ? " · Between sections" : ""}`,
    }),
  },
});

const site = defineType({
  name: "site",
  title: "Site settings",
  type: "document",
  fields: [
    defineField({ name: "title", title: "Site title", type: "string", validation: (rule) => rule.required() }),
    defineField({
      name: "siteKey",
      title: "Site key",
      type: "slug",
      hidden: true,
      initialValue: { current: "primary" },
      validation: (rule) => rule.required(),
    }),
    defineField({ name: "defaultDescription", title: "Default SEO description", type: "text", rows: 3 }),
  ],
});

const page = defineType({
  name: "page",
  title: "Page",
  type: "document",
  groups: [
    { name: "content", title: "Content", icon: ThLargeIcon, default: true },
    { name: "settings", title: "Page settings", icon: CogIcon },
  ],
  fields: [
    defineField({
      name: "site",
      title: "Site",
      type: "reference",
      to: [{ type: "site" }],
      // Weak so pages can be saved before the site-primary settings document exists.
      weak: true,
      hidden: true,
      // initialValue is used verbatim, so the reference must be marked weak here too.
      initialValue: { _ref: "site-primary", _weak: true },
      validation: (rule) => rule.required(),
    }),
    defineField({ name: "title", title: "Page title", type: "string", group: "settings", validation: (rule) => rule.required() }),
    defineField({ name: "slug", title: "Page address", type: "slug", group: "settings", options: { source: "title" }, validation: (rule) => rule.required() }),
    defineField({ name: "seoDescription", title: "Search description", type: "text", group: "settings", rows: 3 }),
    defineField({ name: "sections", title: "Page sections", description: "Drag sections to change their order.", type: "array", group: "content", of: [defineArrayMember({ type: "heroSection" }), defineArrayMember({ type: "richTextSection" }), defineArrayMember({ type: "imageTextSection" }), defineArrayMember({ type: "imageSection" }), defineArrayMember({ type: "callToActionSection" }), defineArrayMember({ type: "threeColumnCalloutSection" }), defineArrayMember({ type: "socialMediaSection" }), defineArrayMember({ type: "testimonialsSection" }), defineArrayMember({ type: "logoCarouselSection" }), defineArrayMember({ type: "sectionGrid" }), defineArrayMember({ type: "sidebarSection" }), defineArrayMember({ type: "faqSection" }), defineArrayMember({ type: "menuSection" }), defineArrayMember({ type: "menuJumpSection" }), defineArrayMember({ type: "eventListSection" }), defineArrayMember({ type: "itemPurchaseSection" }), defineArrayMember({ type: "embedSection" }), defineArrayMember({ type: "countdownSection" })] }),
  ],
  preview: { select: { title: "title", subtitle: "slug.current" } },
});

export const schemaTypes = [blockContent, heroButton, heroSection, richTextSection, imageTextSection, imageSection, callToActionSection, threeColumnCalloutSection, socialProfile, socialMediaSection, testimonial, testimonialsSection, logo, logoCarouselSection, sectionGrid, sidebarSection, faqItem, faqSection, menuLink, menuSection, menuJumpSection, eventListSection, itemPurchaseSection, embedSection, countdownSection, site, page];
