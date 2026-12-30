import type { OrganisationType } from "@dance-engine/schemas/organisation";
import type { Palette } from "@dance-engine/ui/theme/palette";
import { orgColourCss } from "@/lib/orgColourCss";

/**
 * The colour variables for everything inside the org-colours element (ORG_COLOURS_CLASS) this is put in.
 * `defaults` is the site theme's palette. It's also left on the element for ThemePreviewBridge to use.
 */
export default function OrgColourStyle({ org, defaults, id }: { org: OrganisationType; defaults?: Palette; id?: string }) {
  return (
    <style
      id={id}
      data-org-colour-defaults={JSON.stringify(defaults ?? {})}
      dangerouslySetInnerHTML={{ __html: orgColourCss(org, defaults) }}
    />
  );
}
