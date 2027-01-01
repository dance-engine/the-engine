import { draftMode, headers } from 'next/headers';
import { VisualEditing } from 'next-sanity/visual-editing';
import { Geist, Geist_Mono, Luckiest_Guy, Oswald, Yesteryear, Caveat_Brush, Reenie_Beanie, Shadows_Into_Light_Two, Cormorant_Garamond, Inter, Permanent_Marker, Kaushan_Script, Amatic_SC} from "next/font/google";
import "./globals.css";
import ThemePreviewBridge from "@/components/ThemePreviewBridge";
import { THEME_PREVIEW_HEADER } from "@/lib/themePreview";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

const oswald = Oswald({
  variable: "--font-oswald",
  subsets: ["latin"],
});

const luckiestGuy = Luckiest_Guy({
  variable: "--font-luckiest-guy",
  weight: "400",
  subsets: ["latin"],
});

const yesteryear = Yesteryear({
  variable: "--font-yesteryear",
  weight: "400",
  subsets: ["latin"],
});

const caveatBrush = Caveat_Brush({
  variable: "--font-caveat-brush",
  weight: "400",
  subsets: ["latin"],
});

const reenieBeanie = Reenie_Beanie({
  variable: "--font-reenie-beanie",
  weight: "400",
  subsets: ["latin"],
});

const shadowsIntoLightTwo = Shadows_Into_Light_Two({
  variable: "--font-shadows-into-light-two",
  weight: "400",
  subsets: ["latin"],
});

// classy-candela theme: an elegant serif for headings, with italics.
const cormorantGaramond = Cormorant_Garamond({
  variable: "--font-cormorant-garamond",
  weight: ["400", "500", "600"],
  style: ["normal", "italic"],
  subsets: ["latin"],
});

// cool-nights theme: Inter for everything, and a marker pen for the numbered feature cards.
const inter = Inter({
  variable: "--font-inter",
  subsets: ["latin"],
});

const permanentMarker = Permanent_Marker({
  variable: "--font-permanent-marker",
  weight: "400",
  subsets: ["latin"],
});

// newcastle-salsa-congress theme: brush lettering for titles and hand-drawn capitals for headings, as in its logo.
// Not preloaded, as only that theme uses them.
const kaushanScript = Kaushan_Script({
  variable: "--font-kaushan-script",
  weight: "400",
  subsets: ["latin"],
  preload: false,
});

const amaticSc = Amatic_SC({
  variable: "--font-amatic-sc",
  weight: "700",
  subsets: ["latin"],
  preload: false,
});

const domainConfig: Record<string, { title: string; favicon: string }> = {
  'power-of-woman': {
    title: 'Power of Woman',
    favicon: '/favicons/pow/favicon.ico',
  },
  'rebel-sbk': {
    title: 'Rebel SBK',
    favicon: '/favicons/rebel-sbk/favicon.ico',
  },
  'latin-soul': {
    title: 'Latin Soul',
    favicon: '/favicons/latin-soul/favicon.ico',
  },
  'cuban-y-dominican': {
    title: 'Cuban y Dominican',
    favicon: '/favicons/cuban-y-dominican/favicon.ico',
  },  
  'merseyside-latin-festival': {
    title: 'Merseyside Latin Festival',
    favicon: '/favicons/merseyside-latin-festival/favicon.ico',
  },
  default: {
    title: 'Event powered by Dance Engine',
    favicon: '/favicons/default.ico',
  },
};

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const draftModeStore = await draftMode();
  // Opened by the core theme editor's preview frame (middleware sets this from ?theme-preview=).
  const themePreview = Boolean((await headers()).get(THEME_PREVIEW_HEADER));

  return (
    <html lang="en">
      <body
        className={`${geistSans.variable} ${geistMono.variable} \
        ${yesteryear.variable} ${shadowsIntoLightTwo.variable} ${reenieBeanie.variable} ${caveatBrush.variable} ${oswald.variable} ${luckiestGuy.variable} ${cormorantGaramond.variable} ${inter.variable} ${permanentMarker.variable} ${kaushanScript.variable} ${amaticSc.variable} \
        antialiased min-h-full`}
      >
        {children}
        {draftModeStore.isEnabled && <VisualEditing />}
        {themePreview && <ThemePreviewBridge />}
      </body>
    </html>
  )
}




export async function generateMetadata() {
  const host = (await headers()).get('x-site-org') || '';
  const config = domainConfig[host] || {
    title: "Event powered by Dance Engine",
    favicon: '/favicons/default/default.ico',
  };

  return {
    title: `${config.title}${process.env.NODE_ENV=='development' ? " - DEV" : ""}`,
    icons: {
      icon: config.favicon,
    },
  };
}
