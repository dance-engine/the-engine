import Link from "next/link";
import TopLevelNavigation from "@/components/header/TopLevelNavigation";
import type { NavigationColours } from "@/components/header/TopLevelNavigation";
import type { HeaderProps } from "../types";
import { headerBackground, headerText } from "./styles";

// Uses the org's theme colours when it has set them: secondary for the menu bar, primary for the
// hover block and mobile menu button. Anything not set keeps TopLevelNavigation's own colours.
// They're CSS variables (from the org-colours element around the header), not values, so the core
// theme editor's preview can change them as colours are picked.
export function menuColours(): NavigationColours {
  return {
    background: "var(--org-custom-secondary, var(--color-keppel-logo))",
    text: "var(--org-custom-secondary-text, var(--color-white))",
    hoverBackground: "var(--org-custom-primary, var(--color-cerise-logo))",
    hoverText: "var(--org-custom-primary-text, var(--color-slate-950))",
    buttonBackground: "var(--org-custom-primary, var(--menu-bg))",
    buttonText: "var(--org-custom-primary-text, var(--menu-fg))",
  };
}

export default function Header({ org, links }: HeaderProps) {
  return (
    <header className={`relative w-full ${headerBackground} ${headerText}`}>
      <div className="flex justify-center">
        <div className='max-w-4xl w-4xl px-4 uppercase font-black lg:px-0 py-3 '>
          {
            org?.organisation !== 'rebel-sbk' && org?.organisation !== 'cuban-y-dominican' ?
              <Link href="/" className='block w-full flex items-center justify-center'>{org.logo ? <img src={org.logo} alt={org.name} className='max-w-full w-2/3 sm:w-48'/> : org.name}</Link>
              : null
          }
        </div>
      </div>
      {links.length > 0 && <TopLevelNavigation links={links} colours={menuColours()} />}
    </header>
  );
}
