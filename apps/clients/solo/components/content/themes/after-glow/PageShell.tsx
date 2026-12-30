import type { PageShellProps } from "../types";
import { glow } from "./styles";

// The glows, on a tile that repeats down the page. Each fades out before the tile's edges, so there are no seams.
const glows = [
  `radial-gradient(ellipse 60% 520px at 85% 560px, ${glow("--org-custom-background-dark", 0.4)}, transparent)`,
  `radial-gradient(ellipse 65% 470px at 5% 480px, ${glow("--org-custom-secondary", 0.35)}, transparent)`,
  `radial-gradient(ellipse 60% 420px at 80% 1370px, ${glow("--org-custom-accent", 0.35)}, transparent)`,
].join(", ");

// Sections without a "Background colour" are see-through with the page's text colours, so the glows show behind them.
const shellClasses = [
  // Clipped, as tilted pictures and their stickers can reach past the edge.
  "min-h-[70vh] overflow-clip bg-(--org-custom-background-light,var(--color-white)) text-(--section-fg)",
  "[--section-bg:transparent]",
  "[--section-fg:var(--org-custom-background-light-text,var(--color-slate-950))]",
  "[--section-muted:var(--org-custom-background-light-muted,var(--color-slate-600))]",
  "[--section-border:var(--org-custom-background-light-border,var(--color-slate-200))]",
  // A "Between sections" countdown is a card, so its text follows the card colour.
  "[&_[data-countdown-between]]:[--section-fg:var(--org-custom-surface-light-text,var(--color-slate-950))]",
  "[&_[data-countdown-between]]:[--section-muted:var(--org-custom-surface-light-muted,var(--color-slate-600))]",
  "[&_[data-countdown-between]]:[--section-border:var(--org-custom-surface-light-border,var(--color-slate-200))]",
  // Heavy, tight headings everywhere.
  "[&_h2]:font-black [&_h2]:tracking-[-0.045em] [&_h2]:text-balance [&_h3]:font-extrabold [&_h3]:tracking-[-0.03em]",
  // Every "Label above heading" is a tilted paper label, including those in default-theme sections.
  "[&_[data-eyebrow]]:inline-block [&_[data-eyebrow]]:-rotate-2 [&_[data-eyebrow]]:rounded-full [&_[data-eyebrow]]:px-4 [&_[data-eyebrow]]:py-1.5",
  "[&_[data-eyebrow]]:mb-4 [&_[data-eyebrow]]:text-sm [&_[data-eyebrow]]:font-medium [&_[data-eyebrow]]:normal-case [&_[data-eyebrow]]:tracking-normal [&_[data-eyebrow]]:opacity-100",
  "[&_[data-eyebrow]]:bg-(--org-custom-surface-light,var(--color-white)) [&_[data-eyebrow]]:text-(--org-custom-surface-light-text,var(--color-slate-950))",
  "[&_[data-eyebrow]]:shadow-[0_20px_60px_-3px_#0000001a,0_4px_14px_#00000014]",
].join(" ");

export default function PageShell({ children }: PageShellProps) {
  return (
    <main className={shellClasses} style={{ backgroundImage: glows, backgroundSize: "100% 1800px" }}>
      {children}
    </main>
  );
}
