import Link from "next/link";
import TopLevelNavigation from "@/components/header/TopLevelNavigation";
import { headerBackground, headerText } from "../default/styles";
import type { HeaderProps } from "../types";

// The org's header colour, with the logo on the left and the links as pills on the right. The header colour is the
// org's on every page, event pages included, so the logo always sits on the colour it was made for.
export default function Header({ org, links }: HeaderProps) {
  return (
    <header
      className={`relative z-30 w-full ${headerBackground} ${headerText} [--ag-header:var(--org-custom-header,var(--org-custom-surface-dark,var(--color-black)))] [--ag-header-text:var(--org-custom-header-text,var(--org-custom-surface-dark-text,var(--color-white)))]`}
    >
      {/* min-h-20: the mobile menu button (absolute, top right, 48px) sits inside the bar. */}
      <div className="relative mx-auto flex min-h-20 max-w-6xl items-center gap-8 py-3 pr-20 pl-4 sm:pl-6 md:pr-6">
        <Link href="/" className="shrink-0 text-xl font-black tracking-[-0.045em] no-underline">
          {org.logo ? <img src={org.logo} alt={org.name} className="h-12 w-auto max-w-48 object-contain" /> : org.name}
        </Link>
        {links.length > 0 && (
          <div className="ml-auto md:flex-1 [&_nav]:top-4 [&_nav]:right-4 [&_button]:rounded-full max-md:[&_ul]:gap-1 max-md:[&_ul]:p-2 md:[&_ul]:flex-wrap md:[&_ul]:gap-1 [&_a]:rounded-full">
            <TopLevelNavigation
              links={links}
              align="end"
              currentClassName="bg-(--menu-button-bg) text-(--menu-button-fg)"
              buttonLinkClassName="bg-(--org-custom-accent,var(--menu-fg)) text-(--org-custom-accent-text,var(--menu-bg)) hover:opacity-85 md:ml-2"
              colours={{
                background: "var(--ag-header)",
                text: "var(--ag-header-text)",
                hoverBackground: "color-mix(in srgb, var(--ag-header-text) 15%, transparent)",
                hoverText: "var(--ag-header-text)",
                buttonBackground: "var(--org-custom-secondary, var(--ag-header-text))",
                buttonText: "var(--org-custom-secondary-text, var(--ag-header))",
              }}
            />
          </div>
        )}
      </div>
    </header>
  );
}
