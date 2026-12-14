import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { ImageResponse } from "next/og";
import { mergePalettes, type ThemeFields } from "@dance-engine/ui/theme/palette";
import { formatOrgLabel } from "../../lib/format";

export const dynamic = "force-dynamic";

// BBPOS WisePOS E idle screen size (portrait).
const WIDTH = 720;
const HEIGHT = 1280;
const LOGO_TYPES = ["image/png", "image/jpeg", "image/gif", "image/svg+xml"];
const DEFAULT_BACKGROUND = "#01164d";
// apps/tools/epos/public/dance-engine-logo-till.png: the wide wordmark at 1200 x 102.
const POWERED_BY_LOGO = "/dance-engine-logo-till.png";
const POWERED_BY_WIDTH = 440;
const POWERED_BY_HEIGHT = Math.round((POWERED_BY_WIDTH * 102) / 1200);

type OrganisationSettings = {
  name?: string | null;
  logo?: string | null;
  logo_secondary_url?: string | null;
  theme?: ThemeFields | null;
};

type EventDetails = {
  logo?: string | null;
  theme?: ThemeFields | null;
};

const fetchJson = async <T,>(url: string): Promise<T | null> => {
  try {
    const response = await fetch(url, { cache: "no-store" });
    return response.ok ? ((await response.json()) as T) : null;
  } catch {
    return null;
  }
};

const nonEmpty = (value: string | null | undefined) => (value && value.trim() ? value.trim() : undefined);

const isColour = (value: unknown): value is string =>
  typeof value === "string" && /^#(?:[0-9a-f]{3}|[0-9a-f]{6})$/i.test(value.trim());

const channels = (hex: string) => {
  const value = hex.trim().slice(1);
  const full = value.length === 3 ? value.split("").map((c) => c + c).join("") : value;
  return [0, 2, 4].map((i) => parseInt(full.slice(i, i + 2), 16));
};

/** WCAG relative luminance, 0 (black) to 1 (white). */
const luminance = (hex: string) => {
  const [r, g, b] = channels(hex).map((c) => {
    const v = c / 255;
    return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
};

/**
 * The screen's background. Logos and the white text are made for a dark background, so an org whose
 * "dark" colour is actually light (e.g. a theme with #ffffff there) gets the Dance Engine navy instead.
 */
const pickBackground = (colour: unknown) =>
  isColour(colour) && luminance(colour) < 0.2 ? colour : DEFAULT_BACKGROUND;

/** A brighter version of a #rgb / #rrggbb colour, for the glow behind the logo. Keeps the hue saturated. */
const brighten = (hex: string, factor: number) => {
  // Very dark colours (near black) need a lift as well as scaling, or the glow vanishes.
  const scaled = channels(hex).map((c) => Math.min(255, Math.round(c * factor + 14)));
  return `rgb(${scaled.join(", ")})`;
};

/** Open Sans Bold (assets/OpenSans-Bold.ttf, OFL), the same face as the EPOS app. Undefined uses the built-in font. */
async function loadFonts() {
  try {
    const data = await readFile(join(process.cwd(), "assets", "OpenSans-Bold.ttf"));
    return [{ name: "Open Sans", data, weight: 700 as const, style: "normal" as const }];
  } catch {
    return undefined;
  }
}

/** Fetch an image ourselves so a missing or odd one is left out rather than failing the render. */
async function loadImage(url: string | URL | null | undefined): Promise<string | null> {
  if (!url) return null;
  try {
    const response = await fetch(url, { cache: "no-store" });
    const type = (response.headers.get("content-type") ?? "").split(";")[0]!.trim();
    if (!response.ok || !LOGO_TYPES.includes(type)) return null;
    const bytes = Buffer.from(await response.arrayBuffer());
    return `data:${type};base64,${bytes.toString("base64")}`;
  } catch {
    return null;
  }
}

/**
 * The idle screen for an organisation's tills: its name small across the top, a logo on a glow
 * of the dark theme colour, and "Powered by Dance Engine" at the bottom.
 * GET /api/till-screen?org=<slug>[&event=<ksuid>]. The EPOS sends this to Stripe when a till is paired.
 *
 * With an event, its own logo and theme come first, the same way its web page themes itself
 * (getEventTheme in packages/ui): the event's colours, then the organisation's unless the event
 * turns inherit_organisation_theme off.
 */
export async function GET(request: Request) {
  const params = new URL(request.url).searchParams;
  const org = params.get("org")?.trim() ?? "";
  const eventKsuid = params.get("event")?.trim() ?? "";
  const apiBaseUrl = process.env.NEXT_PUBLIC_DANCE_ENGINE_API;
  if (!/^[a-z0-9-]+$/.test(org) || (eventKsuid && !/^[A-Za-z0-9]+$/.test(eventKsuid)) || !apiBaseUrl) {
    return Response.json({ message: "Unknown organisation or event." }, { status: 400 });
  }

  // Missing settings or event just mean the defaults below: an organisation without settings
  // still gets a plain screen with its name.
  const [settingsResponse, eventResponse] = await Promise.all([
    fetchJson<{ organisation?: OrganisationSettings }>(`${apiBaseUrl}/public/${org}/settings`),
    eventKsuid ? fetchJson<{ event?: EventDetails }>(`${apiBaseUrl}/public/${org}/events/${eventKsuid}`) : null,
  ]);
  const settings = settingsResponse?.organisation ?? {};
  const event = eventResponse?.event ?? {};

  // The main section colour (the sites' dark bands), its dark-mode value first since the screen is dark.
  // mergePalettes puts the event's theme over the organisation's, and reads themes saved before the
  // palette, where this was "background dark".
  const palette = mergePalettes(settings.theme, event.theme);
  const background = pickBackground(palette.colour_section_main_dark ?? palette.colour_section_main);
  const name = settings.name?.trim() || formatOrgLabel(org);

  // Logos are made for the dark headers on the sites, so they go straight onto the dark colour.
  // The event's logo first, then the organisation's dark-mode logo, then its normal one.
  const loadLogo = async () =>
    (await loadImage(nonEmpty(event.logo))) ??
    (await loadImage(settings.logo_secondary_url)) ??
    (await loadImage(settings.logo));

  const [logo, poweredBy, fonts] = await Promise.all([
    loadLogo(),
    loadImage(new URL(POWERED_BY_LOGO, request.url)),
    loadFonts(),
  ]);

  return new ImageResponse(
    (
      <div
        style={{
          width: WIDTH,
          height: HEIGHT,
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          backgroundColor: background,
          backgroundImage: `radial-gradient(circle at 50% 40%, ${brighten(background, 1.7)} 0%, ${background} 65%)`,
          color: "#ffffff",
          fontFamily: fonts ? "Open Sans" : undefined,
        }}
      >
        {/* Organisation name, small across the top */}
        <div
          style={{
            display: "flex",
            marginTop: 72,
            padding: "0 48px",
            fontSize: 30,
            fontWeight: 600,
            letterSpacing: 1,
            opacity: 0.85,
            textAlign: "center",
          }}
        >
          {logo ? name : ""}
        </div>

        {/* Logo, a little above the middle */}
        <div style={{ display: "flex", flex: 1, alignItems: "center", justifyContent: "center", paddingBottom: 120 }}>
          {logo ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={logo} width={600} height={600} alt="" style={{ objectFit: "contain" }} />
          ) : (
            <div style={{ display: "flex", padding: "0 56px", fontSize: 84, fontWeight: 700, lineHeight: 1.15, textAlign: "center" }}>
              {name}
            </div>
          )}
        </div>

        {/* Powered by Dance Engine */}
        <div style={{ display: "flex", flexDirection: "column", alignItems: "center", marginBottom: 140 }}>
          <div style={{ display: "flex", fontSize: 26, fontWeight: 700, marginBottom: 22 }}>Powered by</div>
          {poweredBy ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={poweredBy} width={POWERED_BY_WIDTH} height={POWERED_BY_HEIGHT} alt="Dance Engine" />
          ) : (
            <div style={{ display: "flex", fontSize: 40, fontWeight: 700, letterSpacing: 12 }}>DANCE ENGINE</div>
          )}
        </div>
      </div>
    ),
    {
      width: WIDTH,
      height: HEIGHT,
      fonts,
      // next/og marks images immutable for a year by default, so the CDN and browsers kept serving a screen made
      // before an organisation changed its logo. The screen must follow the current settings, so never cache it.
      headers: { "Cache-Control": "no-store, max-age=0" },
    },
  );
}
