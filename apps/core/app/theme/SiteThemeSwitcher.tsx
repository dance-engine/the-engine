"use client";

import { FormEvent, useEffect, useState } from "react";
import useClerkSWR from "@dance-engine/utils/clerkSWR";
import { nameFromHypenated } from "@dance-engine/utils/textHelpers";
import { STANDARD_EVENT_LAYOUT, joinSoloThemeName, splitSoloThemeName } from "@dance-engine/utils/solo-themes";
import type { OrgSoloSettings } from "@dance-engine/utils/solo-edge-config-write";

type ThemeOption = OrgSoloSettings["availableThemes"][number];

/** A theme and its variant as one name: "<theme>" or "<theme>--<variant>". */
const fullThemeName = (theme: string, variant: string) => joinSoloThemeName({ theme, variant });

/**
 * Chooses which solo-site theme the org uses, then which of that theme's variants (sub-themes,
 * e.g. "No header"), if it has any, and how it lays out event pages. Stored in the shared Edge Config
 * (`solo.themes`) as one name, "<theme>--<variant>--event-<layout>", not on the organisation record, so
 * it never touches colours.
 */
const SiteThemeSwitcher = ({
  org,
  onPick,
}: {
  org: string;
  /** Called with the full theme name whenever a dropdown changes, before anything is saved. */
  onPick?: (name: string) => void;
}) => {
  const endpoint = `/api/solo-config/${org}`;
  const { data, error, isLoading, mutate } = useClerkSWR(endpoint);
  const settings = data as OrgSoloSettings | undefined;

  const [selectedTheme, setSelectedTheme] = useState("");
  // "" = the theme as it is, without a variant.
  const [selectedVariant, setSelectedVariant] = useState("");
  const [selectedLayout, setSelectedLayout] = useState(STANDARD_EVENT_LAYOUT);
  const [isSaving, setIsSaving] = useState(false);
  const [message, setMessage] = useState<{ tone: "error" | "success"; text: string } | null>(null);

  const currentTheme = settings?.theme ?? "default";
  const current = splitSoloThemeName(currentTheme);
  const currentVariant = current.variant ?? "";
  const currentLayout = settings?.eventLayout ?? STANDARD_EVENT_LAYOUT;

  useEffect(() => {
    setSelectedTheme(current.theme);
    setSelectedVariant(currentVariant);
    setSelectedLayout(currentLayout);
    setMessage(null);
  }, [current.theme, currentVariant, currentLayout, org]);

  const pick = (theme: string, variant: string, eventLayout: string) => {
    setSelectedTheme(theme);
    setSelectedVariant(variant);
    setSelectedLayout(eventLayout);
    setMessage(null);
    onPick?.(joinSoloThemeName({ theme, variant, eventLayout }));
  };

  const selected = fullThemeName(selectedTheme, selectedVariant);

  const unchanged = selected === currentTheme && selectedLayout === currentLayout;

  // Keep the current theme and variant selectable-as-shown even if they aren't ones this org could
  // pick (e.g. a super admin assigned them), so the dropdowns never lie about what's live.
  const themes: ThemeOption[] = settings
    ? (() => {
        const listed = settings.availableThemes.find((theme) => theme.name === current.theme);
        const currentOption: ThemeOption = listed ?? {
          name: current.theme,
          label: nameFromHypenated(current.theme),
          private: false,
          variants: [],
          // Every theme has the default theme's layouts. It may be on one of its own, which isn't listed here.
          eventLayouts: (() => {
            const shared = settings.availableThemes.find((theme) => theme.name === "default")?.eventLayouts ?? [];
            return shared.some((layout) => layout.name === currentLayout)
              ? shared
              : [...shared, { name: currentLayout, label: nameFromHypenated(currentLayout) }];
          })(),
        };
        const withCurrentVariant: ThemeOption =
          currentVariant && !currentOption.variants.some((variant) => variant.name === currentVariant)
            ? {
                ...currentOption,
                variants: [...currentOption.variants, { name: currentVariant, label: nameFromHypenated(currentVariant) }],
              }
            : currentOption;
        return listed
          ? settings.availableThemes.map((theme) => (theme === listed ? withCurrentVariant : theme))
          : [withCurrentVariant, ...settings.availableThemes];
      })()
    : [];

  const selectedOption = themes.find((theme) => theme.name === selectedTheme);
  const variants = selectedOption?.variants ?? [];
  const eventLayouts = selectedOption?.eventLayouts ?? [];
  const selectedLabel = selectedOption
    ? [selectedOption.label, variants.find((variant) => variant.name === selectedVariant)?.label]
        .filter(Boolean)
        .join(" – ")
    : selected;

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!selectedTheme || unchanged) return;
    const layoutLabel = eventLayouts.find((layout) => layout.name === selectedLayout)?.label ?? selectedLayout;

    setIsSaving(true);
    setMessage(null);
    try {
      const res = await fetch(endpoint, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          area: "theme",
          value: joinSoloThemeName({ theme: selectedTheme, variant: selectedVariant, eventLayout: selectedLayout }),
        }),
      });
      const result = await res.json();
      if (!res.ok) {
        setMessage({ tone: "error", text: result.error ?? "Could not change theme." });
        return;
      }
      await mutate(result, { revalidate: false });
      setMessage({
        tone: "success",
        text:
          selected === currentTheme
            ? `Event pages now use the ${layoutLabel} layout. Your site updates within a few seconds.`
            : `Switched to ${selectedLabel}. Your site updates within a few seconds.`,
      });
    } catch {
      setMessage({ tone: "error", text: "Could not change theme. Check your connection and try again." });
    } finally {
      setIsSaving(false);
    }
  };

  if (error) {
    return <p className="text-sm text-red-700 dark:text-red-300">Could not load site theme.</p>;
  }

  const loading = isLoading || !settings;

  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-end">
      <div className="space-y-2 sm:w-72">
        <label htmlFor="site-theme" className="block text-sm font-semibold text-gray-900 dark:text-white">
          Site theme
        </label>
        <select
          id="site-theme"
          value={selectedTheme}
          onChange={(event) => {
            const theme = event.target.value;
            // Keep the chosen variant and event layout if the new theme has ones of the same name (e.g. "No header").
            const next = themes.find((option) => option.name === theme);
            pick(
              theme,
              next?.variants.some((variant) => variant.name === selectedVariant) ? selectedVariant : "",
              next?.eventLayouts.some((layout) => layout.name === selectedLayout) ? selectedLayout : STANDARD_EVENT_LAYOUT,
            );
          }}
          disabled={loading || isSaving}
          className="w-full rounded-md border border-gray-300 dark:border-slate-600 bg-white dark:bg-dark-background px-3 py-2 text-sm"
        >
          {loading ? (
            <option>Loading…</option>
          ) : (
            themes.map((theme) => (
              <option key={theme.name} value={theme.name}>
                {theme.label}
                {theme.private ? " · Private" : ""}
                {theme.name === current.theme ? " (current)" : ""}
              </option>
            ))
          )}
        </select>
      </div>

      {/* Only shown for themes that have variants; its options come from the chosen theme. */}
      {!loading && variants.length > 0 && (
        <div className="space-y-2 sm:w-56">
          <label htmlFor="site-theme-variant" className="block text-sm font-semibold text-gray-900 dark:text-white">
            Variant
          </label>
          <select
            id="site-theme-variant"
            value={selectedVariant}
            onChange={(event) => pick(selectedTheme, event.target.value, selectedLayout)}
            disabled={isSaving}
            className="w-full rounded-md border border-gray-300 dark:border-slate-600 bg-white dark:bg-dark-background px-3 py-2 text-sm"
          >
            <option value="">
              Standard
              {fullThemeName(selectedTheme, "") === currentTheme ? " (current)" : ""}
            </option>
            {variants.map((variant) => (
              <option key={variant.name} value={variant.name}>
                {variant.label}
                {fullThemeName(selectedTheme, variant.name) === currentTheme ? " (current)" : ""}
              </option>
            ))}
          </select>
        </div>
      )}

      {/* The chosen theme's event layouts: the ones every theme has, plus its own. */}
      {!loading && (
        <div className="space-y-2 sm:w-56">
          <label htmlFor="site-event-layout" className="block text-sm font-semibold text-gray-900 dark:text-white">
            Event layout
          </label>
          <select
            id="site-event-layout"
            value={selectedLayout}
            onChange={(event) => pick(selectedTheme, selectedVariant, event.target.value)}
            disabled={isSaving}
            className="w-full rounded-md border border-gray-300 dark:border-slate-600 bg-white dark:bg-dark-background px-3 py-2 text-sm"
          >
            {eventLayouts.map((layout) => (
              <option key={layout.name} value={layout.name}>
                {layout.label}
                {layout.name === currentLayout ? " (current)" : ""}
              </option>
            ))}
          </select>
        </div>
      )}

      <button
        type="submit"
        disabled={isSaving || !settings || unchanged}
        className="whitespace-nowrap rounded-md bg-cerise-on-light px-4 py-2 text-sm font-semibold text-white disabled:cursor-not-allowed disabled:opacity-60"
      >
        {isSaving ? "Switching..." : "Use this theme"}
      </button>

      {message && (
        <p
          role={message.tone === "error" ? "alert" : "status"}
          className={`text-sm sm:self-center ${message.tone === "error" ? "text-red-700 dark:text-red-300" : "text-gray-700 dark:text-dark-secondary"}`}
        >
          {message.text}
        </p>
      )}
    </form>
  );
};

export default SiteThemeSwitcher;
