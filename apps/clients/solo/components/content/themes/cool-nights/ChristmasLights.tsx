import type { CSSProperties } from "react";

// A string of fairy lights across the full width of its (positioned) parent: a green cable along the parent's line
// (set with className, e.g. "top-0") that loops down between the bulbs, with a bulb hanging down from each point
// where the cable meets that line, twinkling out of step with its neighbours. Used along the top of the "christmas"
// variant's Item purchase section.
// The twinkle (data-cn-bulb) is in globals.css and stops for visitors who ask for reduced motion.
// Decoration only, so it's hidden from screen readers and lets clicks through.

const BULB_COLOURS = ["#ff3b3b", "#2ee06b", "#ffd23f", "#45b7ff", "#ff8a2b"];
// A mid green, light enough to show up on the theme's dark navy; the caps a shade darker.
const CABLE_COLOUR = "#5c9a68";
const CAP_COLOUR = "#477a52";

/** How far (px) the cable droops between two bulbs. */
const SAG = 9;

/** Where the bulbs sit along the string, from 0 to 100 (spaced evenly, clear of the ends). */
const bulbPositions = (count: number) => Array.from({ length: count }, (_, position) => ((position + 0.5) / count) * 100);

/**
 * The cable: an SVG strip SAG px deep under the string's line. Along the line the drawing stretches to fit
 * (preserveAspectRatio="none"); its depth is always SAG px, so the loops look the same at any width, and
 * non-scaling-stroke keeps the line 2px. It runs end to end through every bulb and dips between each pair.
 */
function Cable({ count }: { count: number }) {
  const points = [0, ...bulbPositions(count), 100];
  // A quadratic curve dips half as far as its control point, so the control sits twice the sag down.
  let path = `M ${points[0]} 0`;
  for (let index = 1; index < points.length; index += 1) {
    const middle = (points[index - 1] + points[index]) / 2;
    path += ` Q ${middle} ${2 * (SAG - 1)} ${points[index]} 0`;
  }

  return (
    <svg className="absolute inset-x-0 top-0 w-full overflow-visible" style={{ height: SAG }} viewBox={`0 0 100 ${SAG}`} preserveAspectRatio="none">
      <path d={path} fill="none" stroke={CABLE_COLOUR} strokeWidth={2} strokeLinecap="round" vectorEffect="non-scaling-stroke" />
    </svg>
  );
}

/** One bulb hanging from the cable: colours cycle, and twinkles are spread so neighbours are never in step. */
function Bulb({ along, index }: { along: number; index: number }) {
  const colour = BULB_COLOURS[index % BULB_COLOURS.length];
  return (
    <span className="absolute top-0 flex -translate-x-1/2 flex-col items-center" style={{ left: `${along}%` }}>
      {/* The cap on the cable, then the glass hanging from it. */}
      <span className="h-1.5 w-1.5 rounded-[1px]" style={{ backgroundColor: CAP_COLOUR }} />
      <span
        data-cn-bulb=""
        className="-mt-px h-3.5 w-3"
        style={{
          // Narrow at the cap and full and round at the tip, like a festoon bulb.
          borderRadius: "40% 40% 50% 50% / 30% 30% 70% 70%",
          backgroundColor: colour,
          boxShadow: `0 0 6px 2px ${colour}, 0 0 14px 4px ${colour}66`,
          animationDelay: `${((index * 7) % 11) * 0.17}s`,
        } as CSSProperties}
      />
    </span>
  );
}

/** Fewer bulbs on phones so they aren't crowded. */
export function LightString({ className = "", count = 20, phoneCount = 9 }: { className?: string; count?: number; phoneCount?: number }) {
  return (
    <div aria-hidden="true" className={`pointer-events-none absolute inset-x-0 ${className}`}>
      {[{ bulbs: phoneCount, show: "md:hidden" }, { bulbs: count, show: "hidden md:block" }].map(({ bulbs, show }) => (
        <div key={show} className={`absolute inset-x-0 top-0 h-0 ${show}`}>
          <Cable count={bulbs} />
          {bulbPositions(bulbs).map((along, position) => <Bulb key={position} along={along} index={position} />)}
        </div>
      ))}
    </div>
  );
}
