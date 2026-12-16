import Link from "next/link";
import TopLevelNavigation from "@/components/header/TopLevelNavigation";
import type { HeaderProps } from "../types";
import { coolNightsColourVariables, onHeader } from "./styles";

// A dark bar in the hero's colour, so it runs straight into the hero below: the org's icon logo, or its name in
// bold tight Inter, on the left and the links on the right. Links turn a pale tint of the primary colour on hover,
// the current page is underlined in the primary colour, links marked "Show as a button" are red pills, and the mobile
// menu button is a primary-coloured square.
// The main logo is left for the hero (its "Feature image"), as on the original site.
//
// On a page that opens with a hero, the bar turns see-through and sits over the hero's photo (data-cn-header, see
// globals.css); on other pages it stays a solid bar.
export default function Header({ org, links }: HeaderProps) {
  return (
    <header data-cn-header="" className={`${coolNightsColourVariables} ${onHeader} w-full font-cool-nights`}>
      {/* relative + h-20: the mobile menu button (absolute, top right, 48px) sits inside the bar. */}
      <div className="relative mx-auto flex h-20 max-w-6xl items-center gap-8 px-4 sm:px-6 xl:px-0">
        <Link href="/" className="shrink-0 text-lg font-extrabold tracking-[-0.03em] no-underline">
          {org.logo_icon_url ? <img src={org.logo_icon_url} alt={org.name} className="h-10 w-auto" /> : org.name}
        </Link>
        {links.length > 0 && (
          <div className="ml-auto md:flex-1 [&_nav]:top-4 [&_nav]:right-4 md:[&_nav]:right-auto">
            <TopLevelNavigation
              links={links}
              align="end"
              textSizeClassName="text-[0.95rem]"
              // The underline goes on the label span (*:), as an underline on the link doesn't reach into its inline-block label.
              currentClassName="text-(--menu-fg) *:underline *:decoration-(--cn-action) *:decoration-2 *:underline-offset-8"
              // "Show as a button" (e.g. "Get in touch"): a red pill.
              buttonLinkClassName="bg-(--cn-action) text-(--cn-action-text) hover:brightness-90 md:ml-2 md:rounded-full"
              colours={{
                background: "var(--cn-header)",
                text: "var(--cn-header-text)",
                hoverBackground: "transparent",
                hoverText: "color-mix(in oklab, var(--cn-action) 20%, var(--cn-header-text))",
                buttonBackground: "var(--cn-action)",
                buttonText: "var(--cn-action-text)",
              }}
            />
          </div>
        )}
      </div>
    </header>
  );
}
