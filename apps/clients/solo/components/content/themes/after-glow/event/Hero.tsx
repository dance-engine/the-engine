"use client";

import type { ComponentProps } from "react";
import type { EventSections } from "@dance-engine/ui/event/eventPage";

const cardStyle = { backgroundColor: "var(--area-card)", color: "var(--area-card-text)" };
const shadow = "shadow-[0_20px_60px_-3px_#0000001a,0_4px_14px_#00000014]";

/** Sized to the column (cqi) so the longest word fits on a line, and smaller for a long title. */
const titleSize = (title: string) => {
  const longestWord = Math.max(7, ...title.split(/\s+/).map((word) => word.length));
  return `clamp(2.5rem, ${Math.min(title.length > 32 ? 12 : 23, 157 / longestWord).toFixed(1)}cqi, 7rem)`;
};

/** Three parts for InviteLayout's opening grid: who's inviting you, the title, and the picture as a tilted print. */
export default function Hero({ event, org, theme }: ComponentProps<EventSections["Hero"]>) {
  const picture = event.banner || (theme.inheritOrganisationTheme ? org.banner : "") || "";
  const logo = event.logo || theme.logoSecondaryUrl || theme.logoUrl;
  const showLogo = Boolean(logo && /^https:\/\//.test(logo));

  return (
    <>
      <p
        className={`-rotate-2 justify-self-center rounded-full px-5 py-2.5 text-center text-sm font-medium lg:col-span-2 lg:row-start-1 lg:mb-6 ${shadow}`}
        style={cardStyle}
      >
        <span aria-hidden="true">✨ </span>
        {org.name} invites you
      </p>
      <div className="@container min-w-0 text-center lg:col-start-1 lg:row-start-2 lg:self-end lg:text-left">
        <h1
          className="font-black leading-[0.88] tracking-[-0.06em] text-balance [overflow-wrap:anywhere]"
          style={{ fontSize: titleSize(event.name) }}
        >
          {event.name}
        </h1>
      </div>
      <div className="relative isolate mx-auto my-6 w-4/5 max-w-sm self-center lg:col-start-2 lg:row-span-2 lg:row-start-2 lg:w-[90%] lg:max-w-none">
        <div
          aria-hidden="true"
          className={`absolute inset-0 -z-10 -rotate-[8deg] rounded-2xl ${shadow}`}
          style={{ backgroundImage: "linear-gradient(145deg, var(--brand-accent), var(--brand-secondary))" }}
        />
        {/* Always white, like a photo print: part of the theme, not one of the org's colours. */}
        <div className={`rotate-[5deg] rounded-2xl bg-white p-2.5 ${shadow}`}>
          {picture ? <img src={picture} alt="" className="aspect-[1.15] w-full rounded-lg object-cover" /> : null}
          {showLogo ? (
            // On the hero colour, since that's what logos are made to sit on.
            <div
              className={`flex items-center justify-center rounded-lg ${picture ? "mt-2.5 p-3" : "aspect-[1.15] p-8"}`}
              style={{ backgroundColor: "var(--area-section-main)" }}
            >
              <img
                src={logo}
                alt={org.name}
                className={picture ? "h-12 max-w-full object-contain" : "max-h-full max-w-full object-contain"}
              />
            </div>
          ) : picture ? null : (
            <div
              aria-hidden="true"
              className="flex aspect-[1.15] items-center justify-center rounded-lg text-8xl"
              style={{ backgroundImage: "linear-gradient(45deg, var(--area-section-main), var(--brand-secondary))" }}
            >
              🪩
            </div>
          )}
        </div>
        <span
          aria-hidden="true"
          className={`absolute bottom-[12%] -left-[9%] -rotate-[9deg] rounded-full bg-white px-4 py-2 text-xl sm:text-2xl ${shadow}`}
        >
          🔥 🪩 💖
        </span>
        <span aria-hidden="true" className="absolute -right-[6%] -top-[14%] rotate-12 text-6xl leading-none lg:text-7xl">
          ✦<sup className="text-[0.45em]">✦</sup>
        </span>
      </div>
    </>
  );
}
