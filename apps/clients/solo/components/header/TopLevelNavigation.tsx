"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState, type CSSProperties } from "react";

export type NavigationLink = {
  key: string;
  title: string;
  href: string;
  /** Opens in a new tab (links to other websites). */
  external?: boolean;
  /** "Show as a button" in Sanity: drawn with buttonLinkClassName. */
  button?: boolean;
};

export type NavigationColours = {
  /** Menu background: any CSS colour, e.g. "var(--color-sky-300)" or "#4de1ff". */
  background?: string;
  /** Link and icon colour on that background. */
  text?: string;
  /** Hover block colour behind a link (and the mobile menu button). */
  hoverBackground?: string;
  /** Text colour on the hover block. */
  hoverText?: string;
  /** Mobile menu button colour. Defaults to the menu background. */
  buttonBackground?: string;
  /** Icon colour on the mobile menu button. Defaults to the menu text colour. */
  buttonText?: string;
};

type TopLevelNavigationProps = {
  links: NavigationLink[];
  /** Defaults to the keppel menu with white text. */
  colours?: NavigationColours;
  /** Text size class for the links. */
  textSizeClassName?: string;
  /** Extra classes on each link's label (an inline-block span), e.g. to counter a theme's skew. */
  labelClassName?: string;
  /** Where the links sit in the bar on desktop. Defaults to centred. */
  align?: "center" | "end";
  /** Classes for the link to the current page. Defaults to a block in the org's accent colour, pear green if it has none. */
  currentClassName?: string;
  /** Classes for links marked "Show as a button". Defaults to a rounded block in the hover colours. */
  buttonLinkClassName?: string;
  /** Classes for a "Show as a button" link to the current page. Defaults to currentClassName. */
  currentButtonLinkClassName?: string;
};

export default function TopLevelNavigation({
  links,
  colours,
  textSizeClassName = "text-sm",
  labelClassName = "",
  align = "center",
  currentClassName = "bg-[var(--org-custom-accent,var(--color-pear-logo))] text-[var(--org-custom-accent-text,var(--color-slate-950))]",
  buttonLinkClassName = "bg-(--menu-hover-bg) text-(--menu-hover-fg) hover:brightness-110 md:mx-2 md:my-1.5 md:rounded-md",
  currentButtonLinkClassName,
}: TopLevelNavigationProps) {
  const pathname = usePathname();
  const [isOpen, setIsOpen] = useState(false);

  useEffect(() => setIsOpen(false), [pathname]);

  // Colours are passed down as CSS variables so the classes below stay static for Tailwind.
  const colourVariables = {
    "--menu-bg": colours?.background ?? "var(--color-keppel-logo)",
    "--menu-fg": colours?.text ?? "var(--color-white)",
    "--menu-hover-bg": colours?.hoverBackground ?? "var(--color-cerise-logo)",
    "--menu-hover-fg": colours?.hoverText ?? "var(--color-slate-950)",
    "--menu-button-bg": colours?.buttonBackground ?? "var(--menu-bg)",
    "--menu-button-fg": colours?.buttonText ?? "var(--menu-fg)",
  } as CSSProperties;

  return (
    <nav
      style={colourVariables}
      className="absolute right-0 top-0 z-40 text-(--menu-fg) md:static md:w-full md:bg-(--menu-bg)"
      aria-label="Website"
    >
      <button
        type="button"
        aria-expanded={isOpen}
        aria-controls="mobile-website-menu"
        aria-label={isOpen ? "Close menu" : "Open menu"}
        onClick={() => setIsOpen((open) => !open)}
        className="flex size-12 items-center justify-center bg-(--menu-button-bg) text-(--menu-button-fg) transition hover:bg-(--menu-hover-bg) hover:text-(--menu-hover-fg) md:hidden"
      >
        {isOpen ? (
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="size-6" aria-hidden="true">
            <path strokeLinecap="round" d="M6 6l12 12M18 6 6 18" />
          </svg>
        ) : (
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="size-6" aria-hidden="true">
            <path strokeLinecap="round" d="M4 7h16M4 12h16M4 17h16" />
          </svg>
        )}
      </button>

      <div
        id="mobile-website-menu"
        className={`${isOpen ? "block" : "hidden"} absolute right-0 top-12 w-64 bg-(--menu-bg) md:static md:block md:w-full`}
      >
        <ul className={`flex flex-col md:flex-row md:items-stretch ${align === "end" ? "md:justify-end" : "md:justify-center"}`}>
          {links.map((link) => {
            const isCurrent = pathname === link.href;

            return (
              // On desktop each item stretches to the row's height (a button link's margins make the row taller),
              // and its link fills the item with the label centred, so text links line up with buttons.
              <li key={link.key} className="md:flex">
                <Link
                  href={link.href}
                  target={link.external ? "_blank" : undefined}
                  rel={link.external ? "noopener noreferrer" : undefined}
                  // Same-page #anchor links don't change the pathname, so close the mobile menu here too.
                  onClick={() => setIsOpen(false)}
                  aria-current={isCurrent ? "page" : undefined}
                  className={`block px-4 py-3 ${textSizeClassName} font-semibold transition-colors md:flex md:items-center md:py-2.5 ${
                    isCurrent
                      ? (link.button && currentButtonLinkClassName) || currentClassName
                      : link.button
                        ? buttonLinkClassName
                        : "text-(--menu-fg) hover:bg-(--menu-hover-bg) hover:text-(--menu-hover-fg)"
                  }`}
                >
                  <span className={`inline-block ${labelClassName}`}>{link.title}</span>
                </Link>
              </li>
            );
          })}
        </ul>
      </div>
    </nav>
  );
}
