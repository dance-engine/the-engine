import Link from "next/link";
import TopLevelNavigation from "@/components/header/TopLevelNavigation";
import type { NavigationColours } from "@/components/header/TopLevelNavigation";
import type { HeaderProps } from "../types";
import { headerBackground, headerText } from "../default/styles";

// Menu colours come from the org's theme in the core app (Settings → Theme):
// secondary is the menu bar; primary is for interaction (the hover block and the mobile menu button).
// Text picks white or near-black for contrast. Orgs without theme colours get the shared defaults.
// They're the --org-color-* variables (always set, on the org-colours element around the header), so the
// core theme editor's preview can change them as colours are picked.
function menuColours(): NavigationColours {
  return {
    background: "var(--org-color-secondary)",
    text: "var(--org-color-secondary-text)",
    hoverBackground: "var(--org-color-primary)",
    hoverText: "var(--org-color-primary-text)",
    buttonBackground: "var(--org-color-primary)",
    buttonText: "var(--org-color-primary-text)",
  };
}

// Logo aligned left, with the black band and menu skewed so they slope down to the left.
// The slope is drawn with transforms, which don't change the layout box, so the sloped part
// sits over the top of the next element instead of leaving an empty triangle.
//
// Both layers use the same skew with the origin on the right, so the right-hand edge stays put,
// every point moves down by (distance from the right) × tan(angle), and the layers stay joined.
// Keep the two skew-y values in sync.
export default function Header({ org, links }: HeaderProps) {
  return (
    <header className={`relative z-30 w-full ${headerText}`}>
      <div className="relative flex justify-center">
        {/* Extends upwards (-top-[10vw]) so the skew never pulls the top edge into view. */}
        {/* -bottom-1 runs the black 4px under the menu, so the menu's anti-aliased top edge
            blends into black instead of showing a light seam. */}
        <div aria-hidden="true" className={`absolute inset-x-0 -top-[10vw] -bottom-1 origin-right -skew-y-[2.5deg] ${headerBackground}`} />
        <div className="relative max-w-6xl w-full px-4 uppercase font-black md:px-0 py-3">
          {/* The skew drops the band's bottom edge by (distance from the right) × tan(2.5deg) under the
              logo, while its top stays off-screen. Moving the logo down by half that drop centres it
              vertically in the visible black. 0.0218 = tan(2.5deg) / 2; keep it in sync with the skew.
              Mobile: logo centre is 50vw from the right.
              Desktop: logo centre is ml-10 + w-32/2 = 104px into the max-w-6xl (1152px) column, so
              100vw - 104px below 1152px wide, and 50vw + 576px - 104px above it. */}
          <Link href="/" className="flex w-full items-center justify-center md:justify-start translate-y-[calc(50vw*0.0218)] md:translate-y-[calc(min(100vw_-_104px,50vw_+_472px)*0.0218)]">
            {org.logo ? <img src={org.logo} alt={org.name} className="max-w-full md:w-32 md:ml-10 w-28" /> : org.name}
          </Link>
        </div>
      </div>
      {/* Desktop only: on mobile the menu is an absolutely positioned button + dropdown, so it stays upright. */}
      {links.length > 0 && (
        <div className="md:origin-right md:-skew-y-[2.5deg]">
          <TopLevelNavigation links={links} colours={menuColours()} textSizeClassName="text-base md:text-lg"
            // Undo the wrapper's skew, then rotate by the same angle, so the words are written along the
            // slope without being distorted. One transform list keeps the order exact (skew-y-* and
            // rotate-* are separate CSS properties and would apply the other way round).
            labelClassName="md:[transform:skewY(2.5deg)_rotate(-2.5deg)]"
          />
        </div>
      )}
    </header>
  );
}
