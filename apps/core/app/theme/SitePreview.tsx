"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import useClerkSWR from "@dance-engine/utils/clerkSWR";
import {
  THEME_PREVIEW_EVENT_PARAM,
  THEME_PREVIEW_MESSAGE,
  THEME_PREVIEW_NAME_PARAM,
  THEME_PREVIEW_PARAM,
  THEME_PREVIEW_READY_MESSAGE,
  encodePalette,
  type Palette,
} from "@dance-engine/ui/theme/palette";

type Viewport = "desktop" | "mobile";

/**
 * The org's own site in a frame, showing the colours being edited before they're saved. The frame opens the
 * site with ?theme-preview=<colours>; the site keeps that on every link, so people can browse around. When a
 * colour changes, the new set is posted to the frame (ThemePreviewBridge in the solo app), which restyles the
 * page straight away in the browser. Light/dark forces the site's colour scheme, as the event pages' dark mode would.
 * It opens on startPath, read once: give it a key to change page.
 */
export default function SitePreview({
  org,
  palette,
  eventPalette,
  themeName,
  scheme,
  startPath = "/",
  startLabel = "Home",
  fallback,
}: {
  org: string;
  palette: Palette;
  /** An event's colours, used for the sample event itself; its header keeps `palette`, as on real event pages. */
  eventPalette?: Palette;
  /** The site theme to show, by its full name. Leave out for the one the site is on. */
  themeName?: string;
  scheme: "light" | "dark";
  startPath?: string;
  /** The button that goes back to startPath. */
  startLabel?: string;
  /** Shown instead when the organisation has no site. */
  fallback?: ReactNode;
}) {
  const { data, error, isLoading } = useClerkSWR(`/api/site-preview-origin/${org}`);
  const origin = (data as { origin?: string | null } | undefined)?.origin ?? null;

  const encoded = encodePalette(palette);
  const encodedEvent = eventPalette ? encodePalette(eventPalette) : undefined;
  const frameRef = useRef<HTMLIFrameElement>(null);
  const latest = useRef({ encoded, encodedEvent, scheme });
  latest.current = { encoded, encodedEvent, scheme };

  // The frame's address is only set when the site first loads (or on "Home"); later changes go by message,
  // so the page being looked at stays put.
  const [src, setSrc] = useState<string | null>(null);
  const [path, setPath] = useState(startPath);
  const [viewport, setViewport] = useState<Viewport>("desktop");

  const urlFor = (pagePath: string) => {
    if (!origin) return null;
    const url = new URL(pagePath, origin);
    url.searchParams.set(THEME_PREVIEW_PARAM, latest.current.encoded);
    if (latest.current.encodedEvent) url.searchParams.set(THEME_PREVIEW_EVENT_PARAM, latest.current.encodedEvent);
    if (themeName) url.searchParams.set(THEME_PREVIEW_NAME_PARAM, themeName);
    return url.toString();
  };

  useEffect(() => {
    if (origin && !src) setSrc(urlFor(startPath));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [origin]);

  // Another theme is drawn by the server, so the page has to load again: whichever one is showing.
  const shownTheme = useRef(themeName);
  useEffect(() => {
    if (shownTheme.current === themeName) return;
    shownTheme.current = themeName;
    if (src) setSrc(`${urlFor(path)}&_=${Date.now()}`);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [themeName]);

  const send = () => {
    if (!origin) return;
    frameRef.current?.contentWindow?.postMessage(
      {
        type: THEME_PREVIEW_MESSAGE,
        palette: latest.current.encoded,
        eventPalette: latest.current.encodedEvent,
        scheme: latest.current.scheme,
      },
      origin,
    );
  };

  // Sent as the colour changes, at most once a frame while a picker is being dragged: the site restyles
  // itself in the browser, so this is cheap.
  useEffect(() => {
    const frame = window.requestAnimationFrame(send);
    return () => window.cancelAnimationFrame(frame);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [encoded, encodedEvent, scheme, origin]);

  // The site says which page it's on after each navigation; answer with the current colours, in case they
  // changed while it was loading.
  useEffect(() => {
    const onMessage = (event: MessageEvent) => {
      if (!origin || event.origin !== origin || event.source !== frameRef.current?.contentWindow) return;
      const message = event.data as { type?: string; path?: unknown } | null;
      if (message?.type !== THEME_PREVIEW_READY_MESSAGE) return;
      if (typeof message.path === "string") setPath(message.path);
      send();
    };
    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [origin]);

  if (isLoading) {
    return <p className="p-6 text-sm text-gray-600 dark:text-dark-secondary">Finding your site…</p>;
  }
  if (error || !origin) {
    if (fallback) return fallback;
    return (
      <p className="p-6 text-sm text-gray-600 dark:text-dark-secondary">
        There&apos;s no site set up for this organisation yet, so only the sample event can be previewed.
      </p>
    );
  }

  const openUrl = urlFor(path);

  return (
    <div className="flex h-full min-h-[70vh] flex-col">
      <div className="flex flex-wrap items-center gap-2 border-b border-gray-200 dark:border-slate-700 px-4 py-2 text-sm">
        <button
          type="button"
          onClick={() => setSrc(`${urlFor(startPath)}&_=${Date.now()}`)}
          className="rounded border border-gray-200 dark:border-slate-700 px-2 py-1 text-xs font-semibold text-gray-700 dark:text-dark-secondary"
        >
          {startLabel}
        </button>
        <code className="min-w-0 flex-1 truncate text-xs text-gray-600 dark:text-dark-secondary" title={path}>
          {new URL(origin).host}
          {path}
        </code>
        <div className="inline-flex rounded border border-gray-200 dark:border-slate-700 text-xs">
          {(["desktop", "mobile"] as const).map((option) => (
            <button
              key={option}
              type="button"
              onClick={() => setViewport(option)}
              className={`px-2 py-1 font-semibold capitalize ${
                viewport === option ? "bg-dark-background text-white" : "text-gray-600 dark:text-dark-secondary"
              }`}
            >
              {option}
            </button>
          ))}
        </div>
        {openUrl ? (
          <a
            href={openUrl}
            target="_blank"
            rel="noreferrer"
            className="text-xs font-semibold text-gray-700 underline dark:text-dark-secondary"
          >
            Open in new tab
          </a>
        ) : null}
      </div>
      <div className="flex flex-1 justify-center bg-gray-100 dark:bg-black/30">
        {src ? (
          <iframe
            ref={frameRef}
            src={src}
            title="Site preview"
            onLoad={send}
            className={`h-full min-h-[70vh] border-0 bg-white ${viewport === "mobile" ? "w-[390px] shadow-lg" : "w-full"}`}
          />
        ) : null}
      </div>
    </div>
  );
}
