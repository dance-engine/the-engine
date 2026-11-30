import { headingSize, headingSizeClasses } from "./shared";

/** A section's heading text, scaled up when the editor picked "Big" or "Massive" as its heading size. */
export function HeadingText({ section }: { section: { heading?: string; headingSize?: string } }) {
  const size = headingSize(section);
  if (!size) return <>{section.heading}</>;
  return <span className={headingSizeClasses[size]}>{section.heading}</span>;
}
