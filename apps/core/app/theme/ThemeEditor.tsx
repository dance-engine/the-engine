"use client";

import { useState, type FormEventHandler } from "react";
import EventPreview from "@dance-engine/ui/EventPreview";

export const colourFields = [
  "colour_primary",
  "colour_secondary",
  "colour_background_light",
  "colour_background_dark",
  "colour_surface_light",
  "colour_surface_dark",
] as const;

type ThemeColourField = (typeof colourFields)[number];

export type ThemeEditorValues = Partial<Record<ThemeColourField, string>> & {
  css_vars?: string;
  inherit_organisation_theme?: boolean;
};

const omitInheritanceSetting = (theme: ThemeEditorValues): ThemeEditorValues => {
  const values = { ...theme };
  delete values.inherit_organisation_theme;
  return values;
};

const fieldLabels: Record<ThemeColourField | "css_vars", string> = {
  colour_primary: "Primary",
  colour_secondary: "Secondary",
  colour_background_light: "Light background",
  colour_background_dark: "Dark background",
  colour_surface_light: "Light surface",
  colour_surface_dark: "Dark surface",
  css_vars: "Custom CSS",
};

const fieldDescriptions: Record<ThemeColourField | "css_vars", string> = {
  colour_primary: "Main accent colour used for buttons and highlights.",
  colour_secondary: "Supporting accent colour used across the theme.",
  colour_background_light: "Primary lighter page background colour.",
  colour_background_dark: "Primary darker page background colour.",
  colour_surface_light: "Light panel and content surface colour.",
  colour_surface_dark: "Dark panel and content surface colour.",
  css_vars: "Optional CSS added to every page of your site after the theme's own styles, to change a specific part of the theme, e.g. header { display: none; }. Use full rules with selectors.",
};

export const normalizeThemeHex = (value?: string) => {
  const trimmed = value?.trim() ?? "";
  if (!trimmed) return "";

  const prefixed = trimmed.startsWith("#") ? trimmed : `#${trimmed}`;
  if (/^#[0-9a-fA-F]{3}$/.test(prefixed)) {
    return `#${prefixed[1]}${prefixed[1]}${prefixed[2]}${prefixed[2]}${prefixed[3]}${prefixed[3]}`.toLowerCase();
  }

  return /^#[0-9a-fA-F]{6}$/.test(prefixed) ? prefixed.toLowerCase() : trimmed;
};

const pickerValue = (value?: string) => {
  const normalized = normalizeThemeHex(value);
  return /^#[0-9a-f]{6}$/.test(normalized) ? normalized : "#000000";
};

const PreviewModeToggle = ({
  value,
  onChange,
}: {
  value: "light" | "dark";
  onChange: (mode: "light" | "dark") => void;
}) => (
  <div className="sticky top-0 z-10 flex justify-end border-b border-gray-200 dark:border-slate-700 bg-white dark:bg-dark-background px-4 py-3 sm:px-6">
    <div className="inline-flex rounded-md border border-gray-200 dark:border-slate-700 bg-gray-50 dark:bg-white/5 p-1">
      {(["light", "dark"] as const).map((mode) => (
        <button
          key={mode}
          type="button"
          onClick={() => onChange(mode)}
          className={`rounded px-3 py-1.5 text-sm font-semibold capitalize ${
            value === mode ? "bg-dark-background text-white" : "text-gray-600 dark:text-dark-secondary"
          }`}
        >
          {mode}
        </button>
      ))}
    </div>
  </div>
);

export default function ThemeEditor({
  value,
  onChange,
  onSubmit,
  isSaving,
  inheritedTheme,
  showInheritanceToggle = false,
  saveMessage,
}: {
  value: ThemeEditorValues;
  onChange: (value: ThemeEditorValues) => void;
  onSubmit: FormEventHandler<HTMLFormElement>;
  isSaving: boolean;
  inheritedTheme?: ThemeEditorValues;
  showInheritanceToggle?: boolean;
  saveMessage?: string;
}) {
  const [previewMode, setPreviewMode] = useState<"light" | "dark">("light");
  const updateField = (field: ThemeColourField | "css_vars", nextValue: string) =>
    onChange({ ...value, [field]: nextValue });
  const updateInheritance = (inherit: boolean) =>
    onChange({ ...value, inherit_organisation_theme: inherit });

  const themeValues = omitInheritanceSetting(value);
  const nonEmptyThemeValues = Object.fromEntries(
    Object.entries(themeValues).filter(
      ([, themeValue]) =>
        typeof themeValue !== "string" || themeValue.trim().length > 0,
    ),
  ) as ThemeEditorValues;
  const previewValues =
    showInheritanceToggle && value.inherit_organisation_theme === false
      ? nonEmptyThemeValues
      : { ...inheritedTheme, ...nonEmptyThemeValues };

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,16rem)_minmax(0,1fr)]">
      <section className="rounded-lg border border-gray-200 dark:border-slate-700 bg-white dark:bg-dark-background p-4 sm:p-6">
        <form onSubmit={onSubmit} className="space-y-5">
          {showInheritanceToggle ? (
            <label className="flex items-start gap-2 text-sm text-gray-700 dark:text-dark-secondary">
              <input
                type="checkbox"
                checked={value.inherit_organisation_theme !== false}
                onChange={(event) => updateInheritance(event.target.checked)}
                className="mt-0.5"
              />
              <span>
                <span className="block font-medium">
                  Inherit missing values from the organisation theme
                </span>
                <span className="text-gray-500 dark:text-gray-400">
                  Turn this off to use the event theme on its own, with default
                  values for anything left blank.
                </span>
              </span>
            </label>
          ) : null}

          {colourFields.map((field) => (
            <div key={field} className="space-y-2">
              <div>
                <label
                  htmlFor={field}
                  className="block text-sm font-semibold text-gray-900 dark:text-white"
                >
                  {fieldLabels[field]}
                </label>
                <p className="mt-1 text-sm text-gray-600 dark:text-dark-secondary">
                  {fieldDescriptions[field]}
                </p>
              </div>
              <div className="flex items-center gap-3">
                <input
                  type="color"
                  value={pickerValue(value[field])}
                  onChange={(event) => updateField(field, event.target.value)}
                  className="h-11 w-14 cursor-pointer rounded-md border border-gray-300 dark:border-slate-600 bg-white dark:bg-dark-background p-1"
                  aria-label={`${fieldLabels[field]} picker`}
                />
                <input
                  id={field}
                  type="text"
                  value={value[field] || ""}
                  onChange={(event) => updateField(field, event.target.value)}
                  placeholder="#000000"
                  className="w-full rounded-md border border-gray-300 dark:border-slate-600 px-3 py-2 font-mono text-sm"
                />
              </div>
            </div>
          ))}

          <div className="space-y-2">
            <label
              htmlFor="css_vars"
              className="block text-sm font-semibold text-gray-900 dark:text-white"
            >
              {fieldLabels.css_vars}
            </label>
            <p className="text-sm text-gray-600 dark:text-dark-secondary">{fieldDescriptions.css_vars}</p>
            <textarea
              id="css_vars"
              value={value.css_vars || ""}
              onChange={(event) => updateField("css_vars", event.target.value)}
              rows={6}
              className="w-full rounded-md border border-gray-300 dark:border-slate-600 px-3 py-2 font-mono text-sm"
            />
          </div>

          <button
            type="submit"
            disabled={isSaving}
            className="rounded-md bg-cerise-on-light px-4 py-2 text-sm font-semibold text-white disabled:cursor-not-allowed disabled:opacity-60"
          >
            {isSaving ? "Saving..." : "Save Theme"}
          </button>
          {saveMessage ? (
            <p role="status" className="text-sm text-gray-700 dark:text-dark-secondary">
              {saveMessage}
            </p>
          ) : null}
        </form>
      </section>

      <section className="min-h-[32rem] overflow-hidden rounded-lg border border-gray-200 dark:border-slate-700 bg-white dark:bg-dark-background">
        <PreviewModeToggle value={previewMode} onChange={setPreviewMode} />
        <ThemePreview theme={previewValues} mode={previewMode} />
      </section>
    </div>
  );
}

function ThemePreview({
  theme,
  mode,
}: {
  theme: ThemeEditorValues;
  mode: "light" | "dark";
}) {
  return <EventPreview theme={theme as Record<string, string>} mode={mode} />;
}
