import { headers } from "next/headers";

/**
 * Whether the page was opened with ?preview (middleware.ts turns it into the x-site-preview header, so any
 * server component can tell without the query being passed down). Event listings then include draft events,
 * marked as drafts, and link to their pages with ?preview, as the event page already shows drafts with it.
 */
export async function isPreview(): Promise<boolean> {
  return (await headers()).get("x-site-preview") === "1";
}

/** The query to add to a public events API URL: "?preview" when previewing, otherwise nothing. */
export const previewQuery = (preview: boolean) => (preview ? "?preview" : "");
