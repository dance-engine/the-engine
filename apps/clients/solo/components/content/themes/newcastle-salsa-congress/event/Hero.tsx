"use client";

import type { ComponentProps } from "react";
import type { EventSections } from "@dance-engine/ui/event/eventPage";
import Beams from "../Beams";
import CongressLogo from "../CongressLogo";
import GlitterBall from "../GlitterBall";
import { brushTitle } from "../styles";

/**
 * The congress logo, its beams filling the width of the page, with the event's name under it. An event with its own banner has the name beside it, with the
 * glitter ball hanging behind the picture (not on phones, where the logo is right above it). An event's own logo takes the congress logo's place. The org's logo and
 * banner aren't used.
 */
export default function Hero({ event }: ComponentProps<EventSections["Hero"]>) {
  const picture = event.banner;
  const ownLogo = event.logo && /^https:\/\//.test(event.logo) ? event.logo : undefined;

  return (
    <section
      className="relative isolate overflow-clip px-4 pt-6 pb-28 sm:px-6 lg:px-8"
      style={{ backgroundColor: "var(--area-page)" }}
    >
      {picture ? (
        <div className="mx-auto grid w-full max-w-[var(--event-page-width,80rem)] items-center gap-12 py-8 lg:grid-cols-2 lg:gap-16">
          <div className="relative min-w-0 text-center lg:text-left">
            {ownLogo ? (
              <img src={ownLogo} alt="" className="mx-auto mb-6 h-32 w-auto max-w-72 object-contain lg:mx-0" />
            ) : (
              <CongressLogo className="mx-auto mb-4 size-52 lg:mx-0 lg:-ml-6" />
            )}
            <h1 className={`${brushTitle} text-5xl sm:text-7xl`}>{event.name}</h1>
          </div>
          <div className="relative mx-auto w-full max-w-xl lg:pt-[24%]">
            <GlitterBall className="absolute top-0 max-lg:hidden left-1/2 -z-10 w-[72%] -translate-x-1/2" />
            <img src={picture} alt="" className="aspect-[4/3] w-full rounded-2xl object-cover shadow-[0_30px_80px_-10px_#000] ring-1 ring-white/15" />
          </div>
          {/* The beams fade into the page. */}
          <div aria-hidden="true" className="absolute inset-x-0 bottom-0 -z-10 h-48 bg-linear-to-t from-(--area-page) to-transparent" />
        </div>
      ) : (
        <div className="mx-auto w-full max-w-5xl text-center">
          {ownLogo ? (
            <img src={ownLogo} alt="" className="mx-auto my-8 max-h-80 w-auto max-w-full object-contain" />
          ) : (
            <div className="relative mx-auto max-w-2xl">
              <Beams />
              <CongressLogo className="aspect-square w-full" />
            </div>
          )}
          <h1 className={`${brushTitle} text-5xl sm:text-7xl`}>{event.name}</h1>
          <div aria-hidden="true" className="absolute inset-x-0 bottom-0 -z-10 h-64 bg-linear-to-t from-(--area-page) to-transparent" />
        </div>
      )}
    </section>
  );
}
