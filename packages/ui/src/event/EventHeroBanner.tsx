import { Hero } from "./themes/default/Hero";
import { EventModelType } from "@dance-engine/schemas/events";
import { OrganisationType } from "@dance-engine/schemas/organisation";
import { OrganisationTheme } from "./lib/organisationTheme";

export function getHero({
  event,
  org,
  theme,
}: {
  event: EventModelType;
  org: OrganisationType;
  theme: OrganisationTheme;
}) {
  const bannerImage =
    event.banner || (theme.inheritOrganisationTheme ? org.banner : "") || "";
  const heroLogo = event.logo || theme.logoSecondaryUrl || theme.logoUrl;
  const legacyHero = org.organisation === "rebel-sbk";

  return {
    bannerImage,
    heroLogo,
    legacyHero,
    title: event.name,
    organisationName: org.name,
  };
}

export default function EventHeroBanner(props: Parameters<typeof getHero>[0]) {
  return <Hero {...getHero(props)} />;
}
