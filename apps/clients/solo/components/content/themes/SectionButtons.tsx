import Link from "next/link";
import { stegaClean } from "next-sanity";
import type { SectionButton } from "@/lib/sanity/content";

type Props = {
  buttons?: Array<SectionButton | null>;
  /** Classes for the row (a wrapping flex row). Spacing above it goes here, as it's only drawn when there are buttons. */
  className?: string;
  /** The look of a "Primary" button. */
  primaryClassName: string;
  /** The look of a "Secondary" button: quieter, e.g. an outline. */
  secondaryClassName: string;
};

/**
 * A section's "Buttons" (hero, text, image and text), in order. Buttons without a label or link are skipped, and
 * nothing is drawn when none are left. Each theme passes its own button styles; the data handling is the same for all of them.
 */
export default function SectionButtons({ buttons, className = "", primaryClassName, secondaryClassName }: Props) {
  const complete = (buttons ?? []).filter(
    (button): button is SectionButton & { label: string; href: string } => Boolean(button?.label && button.href),
  );
  if (!complete.length) return null;

  return (
    // not-prose: inside rich text the buttons keep the theme's look instead of the typography plugin's link styles.
    <div className={`not-prose flex flex-wrap gap-3 ${className}`}>
      {complete.map((button) => (
        <Link
          key={button._key}
          href={stegaClean(button.href)}
          className={stegaClean(button.style) === "secondary" ? secondaryClassName : primaryClassName}
        >
          {button.label}
        </Link>
      ))}
    </div>
  );
}
