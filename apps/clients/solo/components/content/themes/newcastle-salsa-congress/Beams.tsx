// The rainbow light beams from the congress logo, spreading from the middle of the element they're put in. They reach far
// past it, so an element around it needs `isolate` and `overflow-clip`. Decoration only.

// [angle it points at (degrees clockwise from straight up), width (degrees), colour], in the logo's order.
const rays: [number, number, string][] = [
  [3, 3, "#ffa62b"], [11, 3.5, "#ffa62b"], [20, 4, "#ffb13d"], [29, 3, "#d9772b"], [38, 2.5, "#8f1535"],
  [47, 3, "#4a1c7a"], [56, 3, "#8f1560"], [64, 3, "#ff1f4b"], [72, 3, "#ff2d3d"], [80, 3, "#ff2d3d"],
  [88, 2.5, "#e0218a"], [96, 2.5, "#a3209b"], [104, 2, "#5b2bb5"], [116, 1.8, "#17e8d4"], [129, 1.8, "#ffcf33"],
  [140, 1.2, "#3a2a9c"], [149, 1.6, "#a23bf0"], [158, 1.8, "#ff1f5f"], [169, 1.2, "#2b2a8c"], [180, 2, "#17e8d4"],
  [191, 1.2, "#2b2a8c"], [203, 1.4, "#6b2bc4"], [214, 1.8, "#c41f5f"], [224, 1.2, "#3a2a9c"], [233, 2, "#17e8d4"],
  [244, 2, "#17d9c5"], [255, 2, "#5b2bb5"], [264, 2.5, "#a3209b"], [272, 2.5, "#ff1f8f"], [280, 3, "#ff2d3d"],
  [288, 3, "#ff4a2d"], [297, 3, "#ff7a2b"], [306, 3, "#b01f8a"], [315, 3, "#5b2bb5"], [324, 3, "#178fa8"],
  [333, 3, "#1fb56b"], [342, 3.5, "#ffa62b"], [352, 3.5, "#ffa62b"],
];

const rayGradient = `conic-gradient(${rays
  .map(([angle, width, colour]) => {
    const start = angle - width / 2;
    const end = angle + width / 2;
    // A third of a degree of blur on each side keeps the edges smooth.
    return `transparent ${start - 0.3}deg, ${colour} ${start}deg, ${colour} ${end}deg, transparent ${end + 0.3}deg`;
  })
  .join(", ")})`;

const fade = "radial-gradient(closest-side, #000 20%, rgb(0 0 0 / 0.45) 50%, transparent)";

export default function Beams() {
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute top-1/2 left-1/2 -z-10 size-[150rem] max-w-none -translate-x-1/2 -translate-y-1/2 opacity-80"
      style={{ backgroundImage: rayGradient, maskImage: fade, WebkitMaskImage: fade }}
    />
  );
}
