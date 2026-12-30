import { headers } from "next/headers";
import type { ComponentType } from "react";
import type { OrganisationType } from "@dance-engine/schemas/organisation";
import Header from "@/components/header/Header";
import DanceEngineFooter from "@/components/footer/DanceEngine";
import { getOrganisationSettings } from "@/components/content/SanityContentRoute";
import OrgColourStyle from "@/components/OrgColourStyle";
import { ORG_COLOURS_CLASS } from "@/lib/orgColourCss";
import { resolveTheme } from "@/components/content/themes/registry";
import type { SectionProps } from "@/components/content/themes/types";
import type { SanityProjectConfig } from "@/lib/sanity/projects";

// Where Stripe sends buyers after a purchase that has no event page of its own: organisation items such as
// class passes (the "Item purchase" section) and the older single-ticket buttons. Shown in the site's theme, like
// its content pages: the org's colours, the theme's header and page, and the message as the theme's call to action.
export default async function CheckoutSuccessPage() {
  const requestHeaders = await headers();
  const organisation = requestHeaders.get("x-site-org") || "default-org";
  const theme = resolveTheme(requestHeaders.get("x-site-theme"));
  const org = (await getOrganisationSettings(organisation)) || ({ name: "Unknown Organisation", organisation: "unknown-org" } as OrganisationType);

  // The call to action only uses its section's fields; it needs no Sanity project or nested sections.
  const CallToAction = theme.sections.callToActionSection as ComponentType<SectionProps<"callToActionSection">>;

  return (
    <div className={`${ORG_COLOURS_CLASS} flex min-h-screen flex-col`}>
      <OrgColourStyle org={org} defaults={theme.palette} />
      <Header org={org} />
      <div className="flex-1">
        <theme.PageShell>
          <CallToAction
            section={{
              _key: "checkout-success",
              _type: "callToActionSection",
              heading: "Purchase complete!",
              // The wording has to fit any purchase: items like class passes as well as event tickets.
              body: "Thank you, your payment has gone through. We'll be in touch at the email you gave at checkout, so keep an eye on your inbox.\n\nIf your purchase includes event tickets, we'll send those to the same email closer to the time.",
              label: "Back to the home page",
              href: "/",
            }}
            project={null as unknown as SanityProjectConfig}
            organisation={organisation}
            renderSection={() => null}
          />
        </theme.PageShell>
      </div>
      <DanceEngineFooter org={organisation} mode="dark" />
    </div>
  );
}
