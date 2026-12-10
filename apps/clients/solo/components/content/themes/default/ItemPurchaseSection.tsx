import { stegaClean } from "next-sanity";
import ItemPurchaseCard, { type PurchasableItem } from "../../ItemPurchaseCard";
import { getOrganisationSettings } from "../../SanityContentRoute";
import type { SectionProps } from "../types";
import PlainOrRichText from "../PlainOrRichText";
import { HeadingText } from "../HeadingText";
import { Eyebrow } from "../Eyebrow";
import { defaultEyebrow, defaultPrimaryButton } from "./styles";

// One of the org's items as a purchase card, beside the section's own text (label, heading, body) selling it.
// The card is the item as Dance Engine has it (name, description, prices), loaded on the server.
// With no heading or body the card is shown on its own, centred. Items that aren't live (or no longer exist) render nothing.
export default async function ItemPurchaseSection({ section, organisation, compact = false }: SectionProps<"itemPurchaseSection">) {
  const [item, org] = await Promise.all([getPublicCatalogueItem(organisation, section.item), getOrganisationSettings(organisation)]);
  if (!item) return null;

  const hasBody = typeof section.body === "string" ? Boolean(section.body.trim()) : Boolean(section.body?.length);
  const hasCopy = Boolean(section.eyebrow?.trim() || section.heading?.trim() || hasBody);
  // Side by side from md up; on phones (and in a grid cell) the text comes first, then the card.
  const sideBySide = hasCopy && !compact;
  const cardFirst = stegaClean(section.cardPosition) === "left";

  const card = (
    <div className="w-full max-w-md rounded-2xl bg-white p-8 text-center text-slate-900 shadow-lg ring-1 ring-slate-900/5">
      <h3 className="text-2xl font-bold">{item.name}</h3>
      {item.description && <p className="mt-3 whitespace-pre-line text-slate-600">{item.description}</p>}
      <div className="mt-6">
        <ItemPurchaseCard item={item} org={org} buttonLabel={section.buttonLabel || "Buy now"} buttonClassName={defaultPrimaryButton} />
      </div>
    </div>
  );

  return (
    <section className={compact ? "h-full p-6" : "px-6 py-14 sm:px-10"}>
      <div
        className={`mx-auto grid max-w-6xl items-center justify-items-center ${compact ? "gap-6" : "gap-10"} ${sideBySide ? "md:grid-cols-2 md:justify-items-stretch" : ""}`}
      >
        {hasCopy && (
          <div className={sideBySide ? (cardFirst ? "md:order-2" : "md:order-1") : "text-center"}>
            <Eyebrow section={section} className={defaultEyebrow} />
            {section.heading && <h2 className="text-3xl font-bold tracking-tight sm:text-4xl"><HeadingText section={section} /></h2>}
            <PlainOrRichText value={section.body} className="mt-4 opacity-80" />
          </div>
        )}
        {sideBySide ? <div className={`flex justify-center ${cardFirst ? "md:order-1" : "md:order-2"}`}>{card}</div> : card}
      </div>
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
    const data = (await response.json()) as { item?: PurchasableItem | null };
    return data.item?.ksuid ? data.item : null;
  } catch {
    return null;
  }
}
