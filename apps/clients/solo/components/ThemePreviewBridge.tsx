"use client";

import { useEffect, useRef } from "react";
import { usePathname, useRouter } from "next/navigation";
import { buildOrganisationTheme } from "@dance-engine/ui/event/lib/organisationTheme";
import {
  PALETTE_VERSION,
  THEME_PREVIEW_EVENT_PARAM,
  THEME_PREVIEW_MESSAGE,
  THEME_PREVIEW_NAME_PARAM,
  THEME_PREVIEW_PARAM,
  THEME_PREVIEW_READY_MESSAGE,
  decodePalette,
  mergePalettes,
  sanitizePalette,
  withDefaultPalette,
  type Palette,
  type ThemeFields,
} from "@dance-engine/ui/theme/palette";
import { ORG_COLOURS_CLASS, themeColourCss } from "@/lib/orgColourCss";
import { isSampleEvent } from "@/lib/sampleEvent";

const LIVE_STYLE_ID = "theme-preview-live";
const EVENT_STYLE_SELECTOR = "style[data-theme-preview-event]";

const currentPreview = () => new URLSearchParams(window.location.search).get(THEME_PREVIEW_PARAM);
const currentEventPreview = () => new URLSearchParams(window.location.search).get(THEME_PREVIEW_EVENT_PARAM);
const onSampleEvent = () => isSampleEvent(window.location.pathname.match(/^\/events\/([^/]+)$/)?.[1] ?? "");

/**
 * The previewed colours as CSS laid over the page's own, so a change shows the moment it's picked:
 * - the org colour variables on every org-colours element (page content and header), every variable declared
 *   in both schemes, so one just cleared goes back to the site theme's own colour or fallback
 * - on an event page, its event theme rebuilt over the previewed org colours (the event's own colours still win)
 *   or, on a sample event, the event colours being edited (eventPalette, complete in itself)
 * Selectors are doubled (.org-colours.org-colours, :root:root) to outrank the server's CSS wherever this style
 * sits in the document.
 */
const previewCss = (palette: Palette, eventPalette: Palette | null) => {
  const theme: ThemeFields = { ...palette, palette_version: PALETTE_VERSION };
  let siteDefaults: Palette = {};
  try {
    const colourStyle = document.querySelector<HTMLStyleElement>("style[data-org-colour-defaults]");
    siteDefaults = sanitizePalette(JSON.parse(colourStyle?.dataset.orgColourDefaults || "{}"));
  } catch {
    // Not valid JSON: preview without the site theme's own colours.
  }
  const parts = [
    themeColourCss(theme, `.${ORG_COLOURS_CLASS}.${ORG_COLOURS_CLASS}`, { complete: true, defaults: siteDefaults }),
  ];

  const eventStyle = document.querySelector<HTMLStyleElement>(EVENT_STYLE_SELECTOR);
  if (eventStyle) {
    try {
      const eventTheme = JSON.parse(eventStyle.dataset.themePreviewEvent || "{}") as ThemeFields;
      const eventColours = eventPalette && onSampleEvent() ? eventPalette : mergePalettes(theme, eventTheme);
      // Where nothing is chosen, the site theme's own colours, as the page itself uses.
      const defaults = sanitizePalette(JSON.parse(eventStyle.dataset.themePreviewDefaults || "{}"));
      parts.push(buildOrganisationTheme(withDefaultPalette(eventColours, defaults)).cssText.replaceAll(":root", ":root:root"));
    } catch {
      // Not valid JSON: leave the event page's own colours.
    }
  }
  return parts.join("\n");
};

/**
 * In the core theme editor's preview frame (the page was opened with ?theme-preview=):
 * - a message from the editor ({ type: THEME_PREVIEW_MESSAGE, palette, scheme }) restyles the page straight
 *   away (previewCss, in a <style> in <head>), forces light or dark mode, and swaps the URL's parameter for
 *   the new colours without reloading
 * - same-site links get the parameter added, so every page opened renders with the previewed colours (and
 *   theme, if another one is being tried out)
 * - after each navigation it tells the editor which page is showing (THEME_PREVIEW_READY_MESSAGE)
 * Only messages from the window that framed this page are listened to, and only palette colours are taken.
 */
export default function ThemePreviewBridge() {
  const router = useRouter();
  const pathname = usePathname();
  const palette = useRef<Palette | null>(null);
  const eventPalette = useRef<Palette | null>(null);
  const appliedEventTheme = useRef<string | null>(null);

  const apply = () => {
    if (!palette.current) return;
    let style = document.getElementById(LIVE_STYLE_ID);
    if (!style) {
      style = document.createElement("style");
      style.id = LIVE_STYLE_ID;
      document.head.appendChild(style);
    }
    appliedEventTheme.current =
      document.querySelector<HTMLStyleElement>(EVENT_STYLE_SELECTOR)?.dataset.themePreviewEvent ?? null;
    style.textContent = previewCss(palette.current, eventPalette.current);
  };

  useEffect(() => {
    const onClick = (event: MouseEvent) => {
      if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      const anchor = (event.target as Element | null)?.closest?.("a");
      if (!anchor || anchor.hasAttribute("download")) return;
      if (anchor.target && anchor.target !== "_self") return;

      const preview = currentPreview();
      const url = new URL(anchor.href, window.location.href);
      if (!preview || url.origin !== window.location.origin) return;
      if (url.searchParams.get(THEME_PREVIEW_PARAM) === preview) return;

      url.searchParams.set(THEME_PREVIEW_PARAM, preview);
      const themeName = new URLSearchParams(window.location.search).get(THEME_PREVIEW_NAME_PARAM);
      if (themeName) url.searchParams.set(THEME_PREVIEW_NAME_PARAM, themeName);
      event.preventDefault();
      event.stopPropagation();
      router.push(`${url.pathname}${url.search}${url.hash}`);
    };

    const onMessage = (event: MessageEvent) => {
      if (window.parent === window || event.source !== window.parent) return;
      const data = event.data as { type?: string; palette?: unknown; eventPalette?: unknown; scheme?: unknown } | null;
      if (data?.type !== THEME_PREVIEW_MESSAGE) return;

      const root = document.documentElement;
      if (data.scheme === "light" || data.scheme === "dark") root.dataset.devColorScheme = data.scheme;
      else delete root.dataset.devColorScheme;

      const next = typeof data.palette === "string" ? decodePalette(data.palette) : null;
      if (!next) return;
      palette.current = next;
      const nextEvent = typeof data.eventPalette === "string" ? data.eventPalette : null;
      eventPalette.current = decodePalette(nextEvent);
      apply();

      // Keep the address in step, so links (and a reload) carry the new colours. Next keeps its router in
      // step with replaceState without fetching the page again.
      const eventParam = onSampleEvent() ? nextEvent : null;
      if (data.palette !== currentPreview() || eventParam !== currentEventPreview()) {
        const url = new URL(window.location.href);
        url.searchParams.set(THEME_PREVIEW_PARAM, data.palette as string);
        if (eventParam) url.searchParams.set(THEME_PREVIEW_EVENT_PARAM, eventParam);
        else url.searchParams.delete(THEME_PREVIEW_EVENT_PARAM);
        window.history.replaceState(window.history.state, "", url);
      }
    };

    // An event page's theme arrives after the page does (the event is loaded in the browser): restyle when it
    // appears or changes.
    let frame = 0;
    const observer = new MutationObserver(() => {
      if (frame) return;
      frame = requestAnimationFrame(() => {
        frame = 0;
        const eventTheme =
          document.querySelector<HTMLStyleElement>(EVENT_STYLE_SELECTOR)?.dataset.themePreviewEvent ?? null;
        if (eventTheme !== appliedEventTheme.current) apply();
      });
    });
    observer.observe(document.body, { childList: true, subtree: true });

    // Capture, so the parameter is added before Next's <Link> handles the click.
    document.addEventListener("click", onClick, true);
    window.addEventListener("message", onMessage);
    return () => {
      observer.disconnect();
      cancelAnimationFrame(frame);
      document.removeEventListener("click", onClick, true);
      window.removeEventListener("message", onMessage);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [router]);

  useEffect(() => {
    // The server renders the org's colours but not the event's, so without the editor (opened in a new tab)
    // those come from the address.
    if (!palette.current && currentEventPreview()) {
      palette.current = decodePalette(currentPreview());
      eventPalette.current = decodePalette(currentEventPreview());
    }
    apply();
    if (window.parent !== window) {
      window.parent.postMessage({ type: THEME_PREVIEW_READY_MESSAGE, path: pathname }, "*");
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pathname]);

  return null;
}
