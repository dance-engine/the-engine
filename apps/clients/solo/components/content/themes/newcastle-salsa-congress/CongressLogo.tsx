/**
 * The congress logo: its lettering on the glitter ball, with the beams fading out to nothing, so it can sit on any
 * background. Made for this theme from the logo on the congress's own site. Size it with className.
 */
export default function CongressLogo({ small = false, className = "" }: {
  /** A lighter file, for up to about 160px wide. */
  small?: boolean;
  className?: string;
}) {
  return (
    <img
      src={`/themes/newcastle-salsa-congress/${small ? "logo-small" : "logo"}.webp`}
      alt="The Newcastle Congress"
      width={small ? 320 : 1400}
      height={small ? 320 : 1400}
      className={`object-contain ${className}`}
    />
  );
}
