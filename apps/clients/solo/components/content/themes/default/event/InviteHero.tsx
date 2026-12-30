"use client";

import type { ComponentProps } from "react";
import type { EventSections } from "@dance-engine/ui/event/eventPage";

/** The "invite" event layout's title and picture: two parts, which InviteLayout's grid sets side by side. */
export default function InviteHero({ event, org, theme }: ComponentProps<EventSections["Hero"]>) {
  const picture = event.banner || (theme.inheritOrganisationTheme ? org.banner : "") || "";
  const logo = event.logo || theme.logoSecondaryUrl || theme.logoUrl;
  const showLogo = Boolean(logo && /^https:\/\//.test(logo));

  return (
    <>
      <div className="min-w-0 lg:col-start-1 lg:row-start-1 lg:self-end">
        <p className="text-sm font-semibold sm:text-base" style={{ color: "var(--area-page-muted)" }}>
          {org.name}
        </p>
        <h1 className="mt-2 text-4xl font-black tracking-tight [overflow-wrap:anywhere] sm:text-5xl lg:text-6xl">
          {event.name}
        </h1>
      </div>
      {/* On the hero colour, as in the standard hero, since that's what logos are made to sit on. */}
      <div
        className="min-w-0 self-center overflow-hidden rounded-xl lg:col-start-2 lg:row-span-2 lg:row-start-1"
        style={{ backgroundColor: "var(--area-section-main)", color: "var(--area-section-main-text)" }}
      >
        {picture ? <img src={picture} alt="" className="aspect-[4/3] w-full object-cover" /> : null}
        {showLogo ? (
          <div className={picture ? "p-4" : "flex aspect-[4/3] items-center justify-center p-8"}>
            <img
              src={logo}
              alt={org.name}
              className={picture ? "mx-auto h-16 max-w-full object-contain" : "max-h-full max-w-full object-contain"}
            />
          </div>
        ) : picture ? null : (
          <div className="flex aspect-[4/3] items-center justify-center p-8 text-center text-3xl font-black">
            {org.name}
          </div>
        )}
      </div>
    </>
  );
}
