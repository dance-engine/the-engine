import { EventModelType } from "@dance-engine/schemas/events";
import { OrganisationType } from "@dance-engine/schemas/organisation";
import { OrganisationTheme } from "./lib/organisationTheme";

export default function EventHeroBanner({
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
  const legacyHero = org.organisation === "rebel-sbk" ;

  return (
    <section
      className="relative isolate overflow-hidden"
      style={{ backgroundColor: "var(--area-section-main)", color: "var(--area-section-main-text)" }}
    >
      {bannerImage ? (
        <div
          className="absolute inset-0 bg-center bg-cover"
          style={{ backgroundImage: `url(${bannerImage})` }}
        />
      ) : null}
      {bannerImage && !legacyHero ? (
        <div
          className="absolute inset-0"
          style={{
            background:
              "linear-gradient(to bottom, color-mix(in srgb, var(--area-section-main) 55%, transparent), color-mix(in srgb, var(--area-section-main) 80%, transparent))",
          }}
        />
      ) : null}
      <div
        className={`relative mx-auto max-w-[var(--event-page-width,80rem)] px-4 sm:px-6 lg:px-8 ${
          bannerImage
            ? "flex min-h-[320px] items-end py-12 lg:min-h-[360px] lg:py-14"
            : "py-8 lg:py-10"
        }`}
      >
        <div className="flex w-full flex-col items-start justify-between gap-6 sm:flex-row sm:items-end sm:gap-8">
          {!legacyHero ? <div className="order-2 max-w-3xl sm:order-1"  >
            <p
              className="mb-2 text-sm font-semibold tracking-tight sm:text-base"
              style={{ color: "var(--area-section-main-muted)" }}
            >
             
            </p>
            <h1 className="max-w-2xl text-4xl font-black tracking-tight sm:text-5xl lg:text-6xl">
              {event.name}
            </h1>
          </div> : null }

          {heroLogo && /^https\:\/\//.test(heroLogo) ? (
            <div className="relative order-1 w-full max-w-[350px] shrink-0 self-center sm:order-2 sm:self-auto lg:max-w-[340px]">
              {/* A soft glow behind the logo, as on the till screen: the hero colour, lighter and a little more
                  saturated, fading out from the middle. Browsers without relative colours just show no glow. */}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute -inset-x-[20%] -inset-y-[60%]"
                style={{
                  background:
                    "radial-gradient(closest-side, oklch(from var(--area-section-main) calc(l + 0.3) calc(c * 1.5) h / 0.9) 0%, transparent 100%)",
                }}
              />
              <img
                src={heroLogo}
                alt={org.name}
                className="relative h-auto max-h-[350px] w-full object-contain md:max-h-[280px]"
              />
            </div>
          ) : null}
        </div>
      </div>
    </section>
  );
}
