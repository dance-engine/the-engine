import Link from "next/link";
import type { CSSProperties } from "react";
import { stegaClean } from "next-sanity";
import type { Logo } from "@/lib/sanity/content";
import type { SanityProjectConfig } from "@/lib/sanity/projects";
import SanityPicture from "../SanityPicture";
import { isLogo } from "../shared";
import type { SectionProps } from "../types";
import { HeadingText } from "../HeadingText";

// Seconds for one logo to travel its own slot width, so the scroll speed stays the same however many logos there are.
const SECONDS_PER_LOGO = 3;

export default function LogoCarouselSection({ section, project }: SectionProps<"logoCarouselSection">) {
  const logos = section.logos?.filter(isLogo) || [];
  if (logos.length === 0) return null;

  const contained = stegaClean(section.width) === "contained";
  const scrolls = stegaClean(section.motion) !== "static" && logos.length > 1;

  return (
    // A subtle grey bar behind the logos. Contained: a rounded panel. Full width: edge to edge, until large
    // screens (1280px+), where it becomes a centred rounded panel up to 1408px wide.
    // bg-current/5 tints from the text colour, so it reads as light grey on light pages and stays subtle on dark ones.
    <section className={contained ? "py-12" : "bg-current/5 py-12 xl:bg-transparent"}>
      <div className={contained ? "mx-6 max-w-6xl rounded-2xl bg-current/5 py-10 sm:mx-10 xl:mx-auto" : "xl:mx-auto xl:w-[calc(100%-5rem)] xl:max-w-[88rem] xl:rounded-2xl xl:bg-current/5 xl:py-10"}>
        {section.heading && (
          <h2 className="mb-8 px-6 text-center text-sm font-semibold uppercase tracking-widest opacity-70"><HeadingText section={section} /></h2>
        )}
        {scrolls ? (
          // Two copies of the list side by side; sliding the track left by one copy's width loops seamlessly.
          // Each copy is at least as wide as the strip (100cqw), so a short list never leaves a gap.
          // Visitors who prefer reduced motion get the still row instead (motion-reduce).
          // py-2 leaves room above and below so a logo zoomed on hover isn't clipped by overflow-hidden.
          <div className="group @container overflow-hidden py-2 [mask-image:linear-gradient(to_right,transparent,black_6%,black_94%,transparent)]">
            <div
              className="flex w-max animate-[logo-marquee_var(--logo-marquee-duration)_linear_infinite] group-hover:[animation-play-state:paused] group-focus-within:[animation-play-state:paused] motion-reduce:hidden"
              style={{ "--logo-marquee-duration": `${logos.length * SECONDS_PER_LOGO}s` } as CSSProperties}
            >
              <LogoList logos={logos} project={project} className="min-w-[100cqw] justify-around" />
              <LogoList logos={logos} project={project} className="min-w-[100cqw] justify-around" hidden />
            </div>
            <LogoList logos={logos} project={project} className="hidden flex-wrap justify-center motion-reduce:flex" />
          </div>
        ) : (
          <LogoList logos={logos} project={project} className="flex-wrap justify-center px-6" />
        )}
      </div>
    </section>
  );
}

function LogoList({ logos, project, className, hidden = false }: { logos: Logo[]; project: SanityProjectConfig; className: string; hidden?: boolean }) {
  return (
    // The repeated copy is hidden from screen readers and keyboard users, so each logo is announced and focusable once.
    <ul className={`flex shrink-0 items-center gap-x-12 gap-y-10 px-6 ${className}`} aria-hidden={hidden || undefined}>
      {logos.map((logo) => {
        const picture = (
          // Each logo is fitted inside the same square (112px on phones, 144px above), so wide and tall logos look a similar size.
          // The image keeps its own shape (not stretched to the square), so its rounded corners follow the logo's edges.
          // The widths cover 2x and 3x screens.
          <SanityPicture
            project={project}
            image={logo.image}
            shape={{ widths: [144, 288, 432] }}
            sizes="(min-width: 640px) 144px, 112px"
            loading="lazy"
            alt={logo.name}
            className="max-h-full max-w-full rounded-xl"
          />
        );
        const href = logo.link ? stegaClean(logo.link) : undefined;
        const external = href ? /^https?:\/\//i.test(href) : false;

        const content = href ? (
          <Link
            href={href}
            tabIndex={hidden ? -1 : undefined}
            {...(external && { target: "_blank", rel: "noopener noreferrer" })}
            className="flex size-full items-center justify-center transition-transform duration-300 hover:scale-110 focus-visible:scale-110 motion-reduce:transition-none"
          >
            {picture}
          </Link>
        ) : (
          <span className="flex size-full items-center justify-center">{picture}</span>
        );

        return (
          <li key={logo._id} className="size-28 shrink-0 sm:size-36">
            {content}
          </li>
        );
      })}
    </ul>
  );
}
