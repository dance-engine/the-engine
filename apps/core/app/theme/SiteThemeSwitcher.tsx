"use client";

import { FormEvent, useEffect, useState } from "react";
import useClerkSWR from "@dance-engine/utils/clerkSWR";
import { nameFromHypenated } from "@dance-engine/utils/textHelpers";
import { SOLO_THEME_VARIANT_SEPARATOR, splitSoloThemeName } from "@dance-engine/utils/solo-themes";
import type { OrgSoloSettings } from "@dance-engine/utils/solo-edge-config-write";

type ThemeOption = OrgSoloSettings["availableThemes"][number];

/** The full theme name stored in Edge Config: "<theme>" or "<theme>--<variant>". */
const fullThemeName = (theme: string, variant: string) =>
  variant ? `${theme}${SOLO_THEME_VARIANT_SEPARATOR}${variant}` : theme;

/**
 * Chooses which solo-site theme the org uses, then which of that theme's variants (sub-themes,
 * e.g. "No header"), if it has any. Stored in the shared Edge Config (`solo.themes`) as
 * "<theme>" or "<theme>--<variant>", not on the organisation record, so it never touches colours.
 */
const SiteThemeSwitcher = ({ org }: { org: string }) => {
  const endpoint = `/api/solo-config/${org}`;
  const { data, error, isLoading, mutate } = useClerkSWR(endpoint);
  const settings = data as OrgSoloSettings | undefined;

  const [selectedTheme, setSelectedTheme] = useState("");
  // "" = the theme as it is, without a variant.
  const [selectedVariant, setSelectedVariant] = useState("");
  const [isSaving, setIsSaving] = useState(false);
  const [message, setMessage] = useState<{ tone: "error" | "success"; text: string } | null>(null);

  const currentTheme = settings?.theme ?? "default";
  const current = splitSoloThemeName(currentTheme);
  const currentVariant = current.variant ?? "";

  useEffect(() => {
    setSelectedTheme(current.theme);
    setSelectedVariant(currentVariant);
    setMessage(null);
  }, [current.theme, currentVariant, org]);

  const selected = fullThemeName(selectedTheme, selectedVariant);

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
  const selectedLabel = selectedOption
    ? [selectedOption.label, variants.find((variant) => variant.name === selectedVariant)?.label]
        .filter(Boolean)
        .join(" – ")
    : selected;

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!selectedTheme || selected === currentTheme) return;

    setIsSaving(true);
    setMessage(null);
    try {
      const res = await fetch(endpoint, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ area: "theme", value: selected }),
      });
      const result = await res.json();
      if (!res.ok) {
        setMessage({ tone: "error", text: result.error ?? "Could not change theme." });
        return;
      }
      await mutate(result, { revalidate: false });
      setMessage({
        tone: "success",
        text: `Switched to ${selectedLabel}. Your site updates within a few seconds.`,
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
    <form onSubmit={handleSubmit} className="flex flex-col gap-3 sm:flex-row sm:items-end">
      <div className="space-y-2 sm:w-72">
        <label htmlFor="site-theme" className="block text-sm font-semibold text-gray-900 dark:text-white">
          Site theme
        </label>
        <select
          id="site-theme"
          value={selectedTheme}
          onChange={(event) => {
            const theme = event.target.value;
            setSelectedTheme(theme);
            // Keep the chosen variant if the new theme has one of the same name (e.g. "No header").
            const nextVariants = themes.find((option) => option.name === theme)?.variants ?? [];
            if (!nextVariants.some((variant) => variant.name === selectedVariant)) setSelectedVariant("");
            setMessage(null);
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
            onChange={(event) => {
              setSelectedVariant(event.target.value);
              setMessage(null);
            }}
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

      <button
        type="submit"
        disabled={isSaving || !settings || selected === currentTheme}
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
