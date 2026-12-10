// A Santa face in a flat style to match the candy canes: a red hat flopping over to the right with a white trim and
// pompom, a peach face with rosy cheeks and dot eyes, a red nose, a white moustache and a cloud of white beard.
// Drawn 100×120. Position and size it with className. Decoration only.

const RED = "#d7263d";
const RED_SHADE = "#b51d31";
const WHITE = "#f4f1ea";
const SKIN = "#f3c9a5";
const CHEEK = "#ec8f8f";
const INK = "#2b2b35";

// The beard: overlapping circles making a fluffy cloud around the bottom of the face.
const BEARD: [number, number, number][] = [
  [27, 72, 10], [73, 72, 10],
  [30, 86, 13], [70, 86, 13],
  [42, 96, 14], [58, 96, 14],
  [50, 104, 13],
];

export default function Santa({ className = "" }: { className?: string }) {
  return (
    <svg aria-hidden="true" viewBox="0 0 100 120" className={`pointer-events-none ${className}`}>
      {/* The hat: up from the brim, over the top, and flopping down to the right; its inside fold a darker red. */}
      <path d="M22 54 Q26 14 60 12 Q84 14 90 44 L82 46 Q76 30 66 30 Q76 40 78 54 Z" fill={RED} />
      <path d="M66 30 Q76 40 78 54 L70 54 Q68 40 66 30 Z" fill={RED_SHADE} />
      <circle cx={86} cy={48} r={7} fill={WHITE} />

      <ellipse cx={50} cy={66} rx={23} ry={17} fill={SKIN} />
      {BEARD.map(([cx, cy, r]) => <circle key={`${cx}-${cy}`} cx={cx} cy={cy} r={r} fill={WHITE} />)}
      {/* The hat's trim, over the top of the face. */}
      <rect x={18} y={48} width={64} height={12} rx={6} fill={WHITE} />

      <circle cx={41} cy={65} r={2.6} fill={INK} />
      <circle cx={59} cy={65} r={2.6} fill={INK} />
      <circle cx={34} cy={71} r={4} fill={CHEEK} fillOpacity={0.7} />
      <circle cx={66} cy={71} r={4} fill={CHEEK} fillOpacity={0.7} />
      {/* The moustache, two curls either side of the nose. */}
      <ellipse cx={43} cy={78} rx={9} ry={5} fill={WHITE} transform="rotate(-12 43 78)" />
      <ellipse cx={57} cy={78} rx={9} ry={5} fill={WHITE} transform="rotate(12 57 78)" />
      <circle cx={50} cy={74} r={3.6} fill={RED_SHADE} />
    </svg>
  );
}
