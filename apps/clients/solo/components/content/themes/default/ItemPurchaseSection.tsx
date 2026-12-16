import type { ReactNode } from "react";
import { stegaClean } from "next-sanity";
import ItemPurchaseCard, { type PurchasableItem } from "../../ItemPurchaseCard";
import { getOrganisationSettings } from "../../SanityContentRoute";
import type { SectionProps } from "../types";
import PlainOrRichText from "../PlainOrRichText";
import { HeadingText } from "../HeadingText";
import { Eyebrow } from "../Eyebrow";
import { isSoldOnItsOwn } from "@dance-engine/ui/event/lib/eventPricing";
import { defaultEyebrow, defaultPrimaryButton, cardArea } from "./styles";

// One of the org's items as a purchase card, beside the section's own text (label, heading, body) selling it.
// The card is the item as Dance Engine has it (name, description, prices), loaded on the server.
// With no heading or body the card is shown on its own, centred. Items that aren't live, aren't sold on their own (or no longer exist) render nothing.
export default function ItemPurchaseSection(props: SectionProps<"itemPurchaseSection">) {
  return ItemPurchaseLayout(props);
}

export type ItemPurchaseLayoutOptions = {
  /** Shown to the left of the section's label and heading, e.g. a small illustration. Not shown when the section has no text. */
  headingDecoration?: ReactNode;
  /** Drawn inside the card, which is then positioned, so it can be placed against the card's edges (e.g. holly in a corner). */
  cardDecoration?: ReactNode;
  /** Drawn inside the section, which is positioned, so it can be placed against the section's edges (e.g. lights along the bottom). */
  sectionDecoration?: ReactNode;
};

/** The default item purchase layout. A theme that keeps the layout but decorates the section (Cool Nights' Christmas lights) calls this with sectionDecoration. */
export async function ItemPurchaseLayout(
  { section, organisation, compact = false }: SectionProps<"itemPurchaseSection">,
  { headingDecoration, cardDecoration, sectionDecoration }: ItemPurchaseLayoutOptions = {},
) {
  const [item, org] = await Promise.all([getPublicCatalogueItem(organisation, section.item), getOrganisationSettings(organisation)]);
  if (!item) return null;

  const hasBody = typeof section.body === "string" ? Boolean(section.body.trim()) : Boolean(section.body?.length);
  const hasCopy = Boolean(section.eyebrow?.trim() || section.heading?.trim() || hasBody);
  // Side by side from md up; on phones (and in a grid cell) the text comes first, then the card.
  const sideBySide = hasCopy && !compact;
  const cardFirst = stegaClean(section.cardPosition) === "left";

  const titles = (
    <>
      <Eyebrow section={section} className={defaultEyebrow} />
      {section.heading && <h2 className="text-3xl font-bold tracking-tight sm:text-4xl"><HeadingText section={section} /></h2>}
    </>
  );
  // A heading decoration goes in a row with the label and heading, to their left (the row is centred when the text is).
  const headingBlock = headingDecoration ? (
    <div className={`flex items-center gap-4 ${sideBySide ? "" : "justify-center"}`}>
      <div className="shrink-0">{headingDecoration}</div>
      <div className="min-w-0">{titles}</div>
    </div>
  ) : titles;

  const card = (
    <div className={`w-full max-w-md rounded-2xl bg-[var(--org-custom-surface-light,var(--color-white))] ${cardArea} text-(--area-text,var(--color-slate-900)) p-8 text-center shadow-lg ring-1 ring-(--area-border,rgb(15_23_42/0.05)) ${cardDecoration ? "relative" : ""}`}>
      <h3 className="text-2xl font-bold">{item.name}</h3>
      {item.description && <p className="mt-3 whitespace-pre-line text-(--area-muted,var(--color-slate-600))">{item.description}</p>}
      <div className="mt-6">
        <ItemPurchaseCard item={item} org={org} buttonLabel={section.buttonLabel || "Buy now"} buttonClassName={defaultPrimaryButton} />
      </div>
      {cardDecoration}
    </div>
  );

  return (
    // Decorations can reach past the card or the section's edges: clip them at the sides, so a phone never scrolls sideways.
    <section className={`${compact ? "h-full p-6" : "px-6 py-14 sm:px-10"} ${sectionDecoration ? "relative" : ""} ${cardDecoration || sectionDecoration ? "overflow-x-clip" : ""}`}>
      <div
        className={`mx-auto grid max-w-6xl items-center justify-items-center ${compact ? "gap-6" : "gap-10"} ${sideBySide ? "md:grid-cols-2 md:justify-items-stretch" : ""}`}
      >
        {hasCopy && (
          <div className={sideBySide ? (cardFirst ? "md:order-2" : "md:order-1") : "text-center"}>
            {headingBlock}
            <PlainOrRichText value={section.body} className="mt-4 opacity-80" />
          </div>
        )}
        {sideBySide ? <div className={`flex justify-center ${cardFirst ? "md:order-1" : "md:order-2"}`}>{card}</div> : card}
      </div>
      {sectionDecoration}
    </section>
  );
}

/** A live organisation item from Dance Engine, or null if it isn't live, doesn't exist or can't be loaded. */
export async function getPublicCatalogueItem(organisation: string, ksuid: string | undefined): Promise<PurchasableItem | null> {
  // In Presentation previews Sanity hides edit markers in strings, so clean the ksuid before using it in a URL.
  const id = ksuid ? stegaClean(ksuid).trim() : "";
  if (!id) return null;
  try {
    const response = await fetch(
      `${process.env.NEXT_PUBLIC_DANCE_ENGINE_API}/public/${organisation}/catalogue/items/${encodeURIComponent(id)}`,
      { next: { revalidate: 60 } },
    );
    if (!response.ok) return null;
    const data = (await response.json()) as { item?: (PurchasableItem & { not_purchaseable?: boolean }) | null };
    // An item that isn't sold on its own (or costs £0) can't be bought from a card.
    return data.item?.ksuid && isSoldOnItsOwn(data.item) ? data.item : null;
  } catch {
    return null;
  }
}
