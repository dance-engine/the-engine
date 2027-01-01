import Beams from "./Beams";

// The glitter ball from the congress logo: a mirror ball on its rod, with coloured rays of light behind it.
// The picture is a 3D render made for this theme. Everything else is CSS. Decoration only.
//
// Size and place it with className. The rays reach far past the ball, so an element around it needs `isolate` and
// `overflow-clip`.

// Glints on the mirrors: [left %, top %, size in rem, delay in seconds].
const glints = [[30, 40, 2.6, 0], [67, 34, 3.2, 1.3], [70, 62, 2.2, 2.6], [42, 76, 2, 3.7]];

export default function GlitterBall({ className = "", dimmed = false }: {
  className?: string;
  /** Darkens the middle of the ball, for a title over it. */
  dimmed?: boolean;
}) {
  return (
    <div aria-hidden="true" className={`pointer-events-none aspect-square select-none ${className}`}>
      <div className="relative isolate size-full">
        <Beams />
        {/* The rod, up and out of sight, and the cap it screws into. */}
        <div className="absolute bottom-[99%] left-1/2 h-[60rem] w-[0.9%] min-w-0.5 -translate-x-1/2 bg-linear-to-r from-neutral-700 via-neutral-400 to-neutral-800" />
        <div className="absolute bottom-[98.5%] left-1/2 h-[5%] w-[4%] -translate-x-1/2 rounded-t-sm bg-linear-to-r from-neutral-800 via-neutral-500 to-neutral-900" />
        <img src="/themes/newcastle-salsa-congress/glitter-ball.webp" alt="" width={1100} height={1100} className="relative size-full max-w-none" />
        {dimmed && (
          <div className="absolute inset-0 rounded-full bg-[radial-gradient(closest-side,rgb(7_6_13/0.72),rgb(7_6_13/0.5)_60%,transparent)]" />
        )}
        {glints.map(([left, top, size, delay]) => (
          <span
            key={left}
            data-nsc-glint=""
            className="absolute -translate-x-1/2 -translate-y-1/2 bg-[radial-gradient(closest-side,#fff,rgb(255_255_255/0.25)_18%,transparent_60%)] [clip-path:polygon(50%_0,54%_46%,100%_50%,54%_54%,50%_100%,46%_54%,0_50%,46%_46%)]"
            style={{ left: `${left}%`, top: `${top}%`, width: `${size}rem`, height: `${size}rem`, animationDelay: `${delay}s` }}
          />
        ))}
      </div>
    </div>
  );
}
