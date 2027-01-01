import type { PageShellProps } from "../types";
import LightSpots from "./LightSpots";
import { contentRoom, headingsInCapitals } from "./styles";

// Sections without a "Background colour" are see-through with the page's text colours, so the spots of light show
// behind them.
const shellClasses = [
  "relative isolate min-h-[70vh] overflow-x-clip bg-(--org-custom-background-light) text-(--section-fg)",
  "[--section-bg:transparent]",
  "[--section-fg:var(--org-custom-background-light-text)]",
  "[--section-muted:var(--org-custom-background-light-muted)]",
  "[--section-border:var(--org-custom-background-light-border)]",
  headingsInCapitals,
  // The capitals are narrow, so section headings are drawn bigger than the default theme's.
  "[&_h2]:text-5xl sm:[&_h2]:text-6xl [&_h3]:font-bold",
  // Every "Label above heading" is brush lettering, including those in default-theme sections.
  "[&_[data-eyebrow]]:mb-3 [&_[data-eyebrow]]:font-glitter-brush [&_[data-eyebrow]]:text-2xl [&_[data-eyebrow]]:font-normal [&_[data-eyebrow]]:normal-case [&_[data-eyebrow]]:tracking-normal [&_[data-eyebrow]]:opacity-100",
  "[&_[data-eyebrow]]:text-(--org-custom-accent,#ffb52e) [&_[data-section-background]_[data-eyebrow]]:text-(--section-fg)",
].join(" ");

export default function PageShell({ children }: PageShellProps) {
  return (
    <main className={shellClasses} style={contentRoom}>
      <LightSpots />
      {children}
    </main>
  );
}
