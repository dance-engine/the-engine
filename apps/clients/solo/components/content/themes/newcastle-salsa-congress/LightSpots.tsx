// The spots of light a glitter ball throws round the room, drifting slowly behind the page. They fill the screen and
// stay with it as the page scrolls. The element around this needs `relative isolate`.

const spot = (x: number, y: number, size: number, colour: string) =>
  `radial-gradient(ellipse ${size}px ${size * 0.72}px at ${x}% ${y}%, ${colour}, transparent)`;

const spots = [
  spot(8, 12, 15, "#ff1f8f80"), spot(27, 34, 11, "#17d9c570"), spot(46, 9, 13, "#ffa62b66"), spot(68, 27, 17, "#a23bf080"),
  spot(88, 14, 11, "#ffffff4d"), spot(14, 61, 12, "#ffa62b66"), spot(37, 78, 16, "#a23bf073"), spot(58, 56, 11, "#ffffff40"),
  spot(79, 69, 14, "#ff1f8f73"), spot(93, 88, 12, "#17d9c566"),
].join(", ");

export default function LightSpots() {
  return (
    <div aria-hidden="true" className="pointer-events-none absolute inset-0 -z-10">
      <div className="sticky top-0 h-dvh max-h-full overflow-clip">
        <div data-nsc-spots="" className="absolute -inset-24" style={{ backgroundImage: spots, backgroundSize: "640px 560px" }} />
      </div>
    </div>
  );
}
