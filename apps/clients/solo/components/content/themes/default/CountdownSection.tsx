import { stegaClean } from "next-sanity";
import CountdownClock from "../CountdownClock";
import StraddleRow from "../StraddleRow";
import PlainOrRichText from "../PlainOrRichText";
import SectionButtons from "../SectionButtons";
import { HeadingText } from "../HeadingText";
import { Eyebrow } from "../Eyebrow";
import type { SectionProps } from "../types";
import { headingSize, sectionAccentOverrideClasses, sectionBackground, sectionBackgroundClasses } from "../shared";
import { areaMutedText, cardArea, defaultEyebrow, defaultOutlineButton, defaultPrimaryButton } from "./styles";

// A countdown to a date and time, centred: optional label, heading and introduction, the ticking numbers with
// "what it counts down to" under them, then buttons.
//
// "In its own band": an ordinary section on the page colour (or its "Background colour").
// "Between sections": a card on a zero-height row, so it sits centred on the join between the sections above and
// below, half over each, on every screen size (see [data-countdown-between] in app/globals.css, which turns it back
// into a band when it's the first or last section). The card takes the "Background colour", or the card colour.
// Squared-off and compact: small corners, no lines around the numbers, tight spacing.
export default function CountdownSection({ section, compact = false }: SectionProps<"countdownSection">) {
  // stegaClean: in Sanity's preview, text carries invisible characters that would break the date.
  const to = stegaClean(section.countdownTo);
  if (!to) return null;

  const between = !compact && stegaClean(section.placement) === "between";
  const background = between ? sectionBackground(section) : undefined;
  const clockSize = (compact ? compactClockSizes : clockSizes)[headingSize(section) ?? "normal"];
  const hasIntro = Boolean(section.eyebrow?.trim() || section.heading?.trim() || section.body);

  const content = (
    <div className="mx-auto max-w-3xl text-center">
      <Eyebrow section={section} className={defaultEyebrow} />
      {section.heading && <h2 className={`font-bold ${between ? "text-2xl" : "text-3xl"}`}><HeadingText section={section} /></h2>}
      <PlainOrRichText value={section.body} className={`${between ? "mt-2" : "mt-4"} ${areaMutedText}`} />
      <CountdownClock
        to={to}
        showSeconds={section.showSeconds !== false}
        finishedText={section.finishedText}
        className={`${hasIntro ? (between ? "mt-4" : "mt-6") : ""} flex flex-wrap justify-center gap-1.5 sm:gap-3`}
        unitClassName={`flex flex-col items-center ${clockSize.unit}`}
        numberClassName={`font-bold leading-none ${clockSize.number}`}
        labelClassName="mt-1 text-[0.6rem] font-semibold sm:mt-1.5 sm:text-[0.65rem] uppercase tracking-[0.12em] opacity-75"
        finishedClassName={`${hasIntro ? "mt-4" : ""} font-bold ${clockSize.number}`}
      />
      {section.countdownLabel && <p className={`mt-3 font-semibold ${areaMutedText}`}>{section.countdownLabel}</p>}
      <SectionButtons
        buttons={section.buttons}
        className={`${between ? "mt-4" : "mt-6"} justify-center`}
        primaryClassName={defaultPrimaryButton}
        secondaryClassName={defaultOutlineButton}
      />
    </div>
  );

  if (between) {
    // The card paints the "Background colour" itself (SanityPage leaves it unwrapped); the accent override goes on
    // an element inside it, as it reads the colours the card sets. Without one, it takes the card colour.
    const card = background
      ? sectionBackgroundClasses[background]
      : `${cardArea} bg-(--org-custom-surface-light,var(--color-white)) text-(--org-custom-surface-light-text,var(--color-slate-950))`;
    const override = background ? sectionAccentOverrideClasses[background] : undefined;
    return (
      <StraddleRow className="relative z-20 flex items-center justify-center px-4 py-8 sm:px-10">
        <div className={`${card} w-fit max-w-full rounded-sm px-6 py-4 shadow-xl ring-1 ring-black/5 sm:px-10 sm:py-5`}>
          {override ? <div className={override}>{content}</div> : content}
        </div>
      </StraddleRow>
    );
  }

  return <section className={compact ? "h-full p-6" : "px-6 py-14 sm:px-10"}>{content}</section>;
}

// Smaller on phones, so all four fit on one line in the card. The numbers follow the section's "Heading size": Big
// and Massive scale them up with the heading. Each unit keeps a minimum width to match, so the numbers stay evenly
// spaced as they tick. Class strings are written out in full so
// Tailwind finds them.
const clockSizes = {
  normal: { number: "text-2xl sm:text-4xl", unit: "min-w-[3rem] sm:min-w-[4.5rem]" },
  big: { number: "text-3xl sm:text-5xl", unit: "min-w-[3.25rem] sm:min-w-[5.5rem]" },
  massive: { number: "text-4xl sm:text-7xl", unit: "min-w-[3.75rem] sm:min-w-[8rem]" },
};

// In a grid or sidebar cell, a size smaller each.
const compactClockSizes = {
  normal: { number: "text-2xl", unit: "min-w-[3.25rem]" },
  big: { number: "text-3xl", unit: "min-w-[3.75rem]" },
  massive: { number: "text-4xl", unit: "min-w-[4.5rem]" },
};
