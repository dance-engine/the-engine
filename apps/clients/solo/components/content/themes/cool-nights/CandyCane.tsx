// A candy cane in a flat style: a cream stick with red stripes and a hook at the top. Drawn 40×92, standing on its
// foot; `tilt` leans it (degrees, clockwise, about its foot) and `flip` curls the hook right instead of left, so a
// few together can lean different ways. Position and size it with className. Decoration only.

// The stick from its foot up to the hook, which curls over to the left.
const CANE = "M27 88 L27 24 A10 10 0 0 0 7 24 L7 30";

export default function CandyCane({ className = "", tilt = 15, flip = false }: { className?: string; tilt?: number; flip?: boolean }) {
  return (
    // overflow-visible: tilted, the stick and hook reach a little past the drawing's box.
    <svg aria-hidden="true" viewBox="0 0 40 92" className={`pointer-events-none overflow-visible ${className}`}>
      <g transform={flip ? "translate(40 0) scale(-1 1)" : undefined}>
        {/* Flipped, a clockwise tilt in the drawing would lean it the other way on screen, so turn it back. */}
        <g transform={`rotate(${flip ? -tilt : tilt} 27 88)`}>
          {/* A cream a shade darker than white, so the stick still shows against a white card. */}
          <path d={CANE} fill="none" stroke="#eadfcc" strokeWidth={8} strokeLinecap="round" />
          {/* The stripes: the same line again, dashed in red. */}
          <path d={CANE} fill="none" stroke="#d7263d" strokeWidth={8} strokeDasharray="6 7" />
        </g>
      </g>
    </svg>
  );
}
