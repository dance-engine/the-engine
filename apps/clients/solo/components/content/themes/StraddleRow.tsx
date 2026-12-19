"use client";

import { useEffect, useRef, type ReactNode } from "react";

type Props = {
  /** Classes for the row. Its first child is the card that straddles the join. */
  className?: string;
  children: ReactNode;
};

/**
 * The row of a card that sits on the join between two sections, half over each (a "Between sections" countdown).
 * The row is zero height where the CSS makes it so ([data-countdown-between] in app/globals.css); there the card's
 * overhang would cover the neighbours' content, so this adds half the card's height to the padding of the section
 * above (at its bottom) and the section below (at its top). Their background, or an image filling them, grows into
 * the extra space, and their content moves clear of the card.
 *
 * The card's height depends on its text and the screen width, so it is measured in the browser and kept up to date
 * as it changes. Where the row isn't zero height (phones, first or last on the page) the neighbours are left alone.
 */
export default function StraddleRow({ className = "", children }: Props) {
  const rowRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const row = rowRef.current;
    const card = row?.firstElementChild;
    if (!row || !(card instanceof HTMLElement)) return;

    type Padded = { element: HTMLElement; side: "paddingTop" | "paddingBottom"; inline: string };
    let padded: Padded[] = [];

    // Put the neighbours' own padding back, so it can be measured afresh.
    const restore = () => {
      for (const { element, side, inline } of padded) element.style[side] = inline;
      padded = [];
    };

    const pad = (element: Element | null, side: Padded["side"], extra: number) => {
      if (!(element instanceof HTMLElement)) return;
      const inline = element.style[side];
      const own = parseFloat(getComputedStyle(element)[side]) || 0;
      element.style[side] = `${own + extra}px`;
      padded.push({ element, side, inline });
    };

    const update = () => {
      restore();
      if (row.getBoundingClientRect().height > 0) return; // An ordinary band here: nothing overhangs.
      const overhang = Math.ceil(card.getBoundingClientRect().height / 2);
      pad(row.previousElementSibling, "paddingBottom", overhang);
      pad(row.nextElementSibling, "paddingTop", overhang);
    };

    update();
    // The card changes size with its text and the screen width; the row switches between zero height and a band
    // at the breakpoint; in Sanity's preview the neighbouring sections can be added, moved or replaced.
    const resizes = new ResizeObserver(update);
    resizes.observe(card);
    resizes.observe(row);
    const siblings = new MutationObserver(update);
    if (row.parentElement) siblings.observe(row.parentElement, { childList: true });

    return () => {
      resizes.disconnect();
      siblings.disconnect();
      restore();
    };
  }, []);

  return (
    <div ref={rowRef} data-countdown-between="" className={className}>
      {children}
    </div>
  );
}
