"use client";

import { HighlightIconContext } from "@dance-engine/ui/event/contexts/HighlightIconContext";
import type { EventPageLayoutProps } from "@dance-engine/ui/event/eventPage";
import InviteLayout from "../../default/event/InviteLayout";

/**
 * One of the page's colours as a glow: evened out to a mid lightness and see-through, so a very dark or very bright
 * colour is as soft as the others, on light and dark pages alike.
 */
const glow = (colour: string, opacity: number) => `oklch(from var(${colour}) 0.75 min(c, 0.15) h / ${opacity})`;

const glows = [
  `radial-gradient(ellipse 60% 520px at 85% 360px, ${glow("--area-section-main", 0.4)}, transparent)`,
  `radial-gradient(ellipse 65% 470px at 5% 120px, ${glow("--brand-secondary", 0.4)}, transparent)`,
  `radial-gradient(ellipse 60% 500px at 42% 580px, ${glow("--brand-secondary", 0.2)}, transparent)`,
  `radial-gradient(ellipse 65% 420px at 90% 100%, ${glow("--brand-accent", 0.4)}, transparent)`,
].join(", ");

/** The invite layout over After Glow's glows. Clipped, as the tilted picture and its stickers can reach past the edge. */
export default function AfterGlowLayout(props: EventPageLayoutProps) {
  return (
    <div className="min-h-screen overflow-clip" style={{ backgroundImage: glows }}>
      <HighlightIconContext value={<span aria-hidden="true" className="text-base leading-none">⭐</span>}>
        <InviteLayout {...props} />
      </HighlightIconContext>
    </div>
  );
}
