/**
 * A section's "Label above heading": a short line shown small above the heading. Renders nothing when it's empty.
 * Each theme passes its own look in className. Inside rich text (.prose) it's marked not-prose, so the theme's
 * class sets its size and colour; give the heading after it no top margin.
 */
export function Eyebrow({ section, className = "" }: { section: { eyebrow?: string }; className?: string }) {
  if (!section.eyebrow?.trim()) return null;
  return <p data-eyebrow="" className={`not-prose ${className}`}>{section.eyebrow}</p>;
}
