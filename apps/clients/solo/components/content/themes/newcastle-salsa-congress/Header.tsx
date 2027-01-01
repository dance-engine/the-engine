import Link from "next/link";
import TopLevelNavigation from "@/components/header/TopLevelNavigation";
import type { HeaderProps } from "../types";
import CongressLogo from "./CongressLogo";
import { rainbowLine } from "./styles";

// The congress logo on the left and the links on the right, on black, over a line in the light rays' colours. The logo
// is the theme's own, not the org's, and so is the black it was made for.
export default function Header({ links }: HeaderProps) {
  return (
    <header className="relative z-30 w-full bg-black text-white">
      {/* The mobile menu button (absolute, top right, 48px) sits inside the bar. */}
      <div className="relative mx-auto flex min-h-24 max-w-7xl items-center gap-8 pr-20 pl-2 sm:pl-4 md:pr-6">
        <Link href="/" className="shrink-0">
          <CongressLogo small className="size-24" />
        </Link>
        {links.length > 0 && (
          <div className="ml-auto md:flex-1 [&_nav]:top-6 [&_nav]:right-4 [&_button]:rounded-full max-md:[&_ul]:gap-1 max-md:[&_ul]:p-2 md:[&_ul]:flex-wrap md:[&_ul]:gap-1 [&_a]:rounded-full">
            <TopLevelNavigation
              links={links}
              align="end"
              currentClassName="bg-white/15 text-white"
              buttonLinkClassName="bg-(--org-custom-primary,var(--menu-fg)) text-(--org-custom-primary-text,var(--menu-bg)) hover:brightness-110 md:ml-2"
              colours={{
                background: "#000",
                text: "#fff",
                hoverBackground: "#262626",
                hoverText: "#fff",
                buttonBackground: "var(--org-custom-primary, #fff)",
                buttonText: "var(--org-custom-primary-text, #000)",
              }}
            />
          </div>
        )}
      </div>
      <div aria-hidden="true" className={`h-0.5 ${rainbowLine}`} />
    </header>
  );
}
