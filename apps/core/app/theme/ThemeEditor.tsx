"use client";

import { useState, type FormEventHandler } from "react";
import EventPreview from "@dance-engine/ui/EventPreview";
import {
  PALETTE_VERSION,
  mergePalettes,
  normalizeHex,
  paletteField,
  paletteRoleInfo,
  paletteRoles,
  resolvePalette,
  sanitizePalette,
  type Palette,
  type PaletteColourField,
  type PaletteRole,
  type ThemeFields,
} from "@dance-engine/ui/theme/palette";
import SitePreview from "./SitePreview";

/** What the editor holds: every palette colour as typed (possibly half-typed), plus the custom CSS. */
export type ThemeEditorValues = Partial<Record<PaletteColourField, string>> & {
  css_vars?: string;
  inherit_organisation_theme?: boolean;
};

export type PreviewScheme = "light" | "dark";

/** The solo site's pages for its made-up events (lib/sampleEvent.ts in the solo app). */
const sampleEvents = [
  { value: "sample", label: "Two Day Congress" },
  { value: "sample-massive", label: "Massive Event" },
  { value: "sample-basic", label: "Basic Event" },
] as const;
type PreviewTab = "site" | (typeof sampleEvents)[number]["value"];

const brandRoles = paletteRoles.filter((role) => paletteRoleInfo[role].group === "brand");
const areaRoles = paletteRoles.filter((role) => paletteRoleInfo[role].group === "area");

const pickerValue = (value?: string, fallback = "#000000") => normalizeHex(value) ?? fallback;

/** The colours in the editor that are valid, as a palette. Half-typed values are left out. */
export const editorPalette = (values: ThemeEditorValues): Palette => sanitizePalette(values);

const SegmentedControl = <T extends string>({
  value,
  options,
  onChange,
}: {
  value: T;
  options: { value: T; label: string }[];
  onChange: (value: T) => void;
}) => (
  <div className="inline-flex flex-wrap rounded-md border border-gray-200 dark:border-slate-700 bg-gray-50 dark:bg-white/5 p-1">
    {options.map((option) => (
      <button
        key={option.value}
        type="button"
        onClick={() => onChange(option.value)}
        className={`rounded px-3 py-1.5 text-sm font-semibold ${
          value === option.value ? "bg-dark-background text-white" : "text-gray-600 dark:text-dark-secondary"
        }`}
      >
        {option.label}
      </button>
    ))}
  </div>
);

const ColourInput = ({
  id,
  label,
  value,
  placeholder,
  onChange,
}: {
  id: string;
  label: string;
  value?: string;
  placeholder?: string;
  onChange: (value: string) => void;
}) => (
  <div className="flex items-center gap-2">
    <input
      type="color"
      value={pickerValue(value, normalizeHex(placeholder))}
      onChange={(event) => onChange(event.target.value)}
      className="h-9 w-11 shrink-0 cursor-pointer rounded-md border border-gray-300 dark:border-slate-600 bg-white dark:bg-dark-background p-1"
      aria-label={`${label} picker`}
    />
    <input
      id={id}
      type="text"
      value={value || ""}
      onChange={(event) => onChange(event.target.value)}
      placeholder={placeholder || "Not set"}
      aria-label={label}
      className={`w-full min-w-0 rounded-md border px-3 py-1.5 font-mono text-sm ${
        value && !normalizeHex(value)
          ? "border-red-400 dark:border-red-500"
          : "border-gray-300 dark:border-slate-600"
      }`}
    />
    {value ? (
      <button
        type="button"
        onClick={() => onChange("")}
        className="shrink-0 rounded px-1.5 text-sm text-gray-500 hover:text-gray-900 dark:hover:text-white"
        aria-label={`Clear ${label}`}
        title="Clear"
      >
        ×
      </button>
    ) : null}
  </div>
);

/**
 * One palette role: its colour, and an optional dark-mode colour. The dark row shows once ticked (or when the
 * theme already has one); unticking clears it, so dark mode goes back to following the main colour.
 */
const RoleField = ({
  role,
  values,
  inherited,
  onChange,
}: {
  role: PaletteRole;
  values: ThemeEditorValues;
  inherited: Palette;
  onChange: (field: PaletteColourField, value: string) => void;
}) => {
  const info = paletteRoleInfo[role];
  const field = paletteField(role);
  const darkField = paletteField(role, true);
  const [darkOpen, setDarkOpen] = useState(Boolean(values[darkField]));
  const showDark = darkOpen || Boolean(values[darkField]);

  const toggleDark = (enabled: boolean) => {
    setDarkOpen(enabled);
    if (!enabled) onChange(darkField, "");
    else if (!values[darkField]) {
      // Start from the colour it replaces, so the picker opens somewhere sensible.
      const start = normalizeHex(values[field]) ?? inherited[darkField] ?? inherited[field];
      if (start) onChange(darkField, start);
    }
  };

  return (
    <div className="space-y-2">
      <div className="flex items-start justify-between gap-3">
        <div>
          <label htmlFor={field} className="block text-sm font-semibold text-gray-900 dark:text-white">
            {info.label}
          </label>
          <p className="mt-0.5 text-xs text-gray-600 dark:text-dark-secondary">{info.description}</p>
        </div>
        <label className="flex shrink-0 items-center gap-1.5 whitespace-nowrap text-xs text-gray-600 dark:text-dark-secondary">
          <input type="checkbox" checked={showDark} onChange={(event) => toggleDark(event.target.checked)} />
          Dark mode
        </label>
      </div>
      <ColourInput
        id={field}
        label={info.label}
        value={values[field]}
        placeholder={inherited[field]}
        onChange={(value) => onChange(field, value)}
      />
      {showDark ? (
        <div className="flex items-center gap-2 pl-3">
          <span className="w-10 shrink-0 text-xs font-semibold uppercase tracking-wide text-gray-500">Dark</span>
          <div className="min-w-0 flex-1">
            <ColourInput
              id={darkField}
              label={`${info.label} (dark mode)`}
              value={values[darkField]}
              placeholder={inherited[darkField]}
              onChange={(value) => onChange(darkField, value)}
            />
          </div>
        </div>
      ) : null}
    </div>
  );
};

export default function ThemeEditor({
  value,
  onChange,
  onSubmit,
  isSaving,
  inheritedTheme,
  showInheritanceToggle = false,
  saveMessage,
  siteOrg,
  siteTheme,
}: {
  value: ThemeEditorValues;
  onChange: (value: ThemeEditorValues) => void;
  onSubmit: FormEventHandler<HTMLFormElement>;
  isSaving: boolean;
  /** The organisation's theme, for an event's editor: shown as placeholders and filled into the preview. */
  inheritedTheme?: ThemeFields;
  showInheritanceToggle?: boolean;
  saveMessage?: string;
  /**
   * The organisation whose site the preview shows: any page of it, or just the sample events when editing an
   * event's theme, as the rest of the site doesn't use those colours.
   */
  siteOrg?: string;
  /** The site theme picked but maybe not saved yet, by its full name, for the preview to show. */
  siteTheme?: string;
}) {
  const canPreviewSite = Boolean(siteOrg) && !showInheritanceToggle;
  const [previewTab, setPreviewTab] = useState<PreviewTab>(canPreviewSite ? "site" : "sample");
  const [previewScheme, setPreviewScheme] = useState<PreviewScheme>("light");

  const updateField = (field: PaletteColourField | "css_vars", nextValue: string) =>
    onChange({ ...value, [field]: nextValue });

  const inherits = !showInheritanceToggle || value.inherit_organisation_theme !== false;
  const ownTheme: ThemeFields = { ...editorPalette(value), palette_version: PALETTE_VERSION };
  const previewPalette = showInheritanceToggle
    ? mergePalettes(inheritedTheme, { ...ownTheme, inherit_organisation_theme: inherits })
    : editorPalette(value);
  // The site header keeps the organisation's colours on event pages, so it matches the logo and the rest of the site.
  const sitePalette = showInheritanceToggle ? resolvePalette(inheritedTheme) : previewPalette;
  const shownAreaRoles = showInheritanceToggle ? areaRoles.filter((role) => role !== "header") : areaRoles;
  const placeholders: Palette = showInheritanceToggle && inherits ? mergePalettes(inheritedTheme, {}) : {};

  // Drawn here rather than by the site, for organisations without one: always the standard event layout.
  const sampleEvent = (
    <EventPreview theme={{ ...previewPalette, palette_version: PALETTE_VERSION }} mode={previewScheme} />
  );

  const renderGroup = (title: string, hint: string, roles: readonly PaletteRole[]) => (
    <fieldset className="space-y-4">
      <div>
        <legend className="text-xs font-semibold uppercase tracking-wider text-gray-500 dark:text-gray-400">{title}</legend>
        <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">{hint}</p>
      </div>
      {roles.map((role) => (
        <RoleField key={role} role={role} values={value} inherited={placeholders} onChange={updateField} />
      ))}
    </fieldset>
  );

  return (
    <div className="grid gap-6 xl:grid-cols-[minmax(0,24rem)_minmax(0,1fr)]">
      <section className="rounded-lg border border-gray-200 dark:border-slate-700 bg-white dark:bg-dark-background p-4 sm:p-6">
        <form onSubmit={onSubmit} className="space-y-6">
          {showInheritanceToggle ? (
            <label className="flex items-start gap-2 text-sm text-gray-700 dark:text-dark-secondary">
              <input
                type="checkbox"
                checked={value.inherit_organisation_theme !== false}
                onChange={(event) => onChange({ ...value, inherit_organisation_theme: event.target.checked })}
                className="mt-0.5"
              />
              <span>
                <span className="block font-medium">Inherit missing values from the organisation theme</span>
                <span className="text-gray-500 dark:text-gray-400">
                  Turn this off to use the event theme on its own, with default values for anything left blank.
                </span>
              </span>
            </label>
          ) : null}

          {renderGroup(
            "Brand colours",
            "Leave a colour blank to use the site theme's own. Text on every colour is picked for you.",
            brandRoles,
          )}
          {renderGroup(
            "Areas",
            "Tick Dark mode to give a colour its own value for visitors whose device is in dark mode.",
            shownAreaRoles,
          )}

          <div className="space-y-2">
            <label htmlFor="css_vars" className="block text-sm font-semibold text-gray-900 dark:text-white">
              Custom CSS
            </label>
            <p className="text-xs text-gray-600 dark:text-dark-secondary">
              Optional CSS added to every page of your site after the theme&apos;s own styles, to change a specific part
              of the theme, e.g. header {"{ display: none; }"}. Use full rules with selectors. Not shown in the preview
              until saved.
            </p>
            <textarea
              id="css_vars"
              value={value.css_vars || ""}
              onChange={(event) => updateField("css_vars", event.target.value)}
              rows={5}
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

      <section className="flex min-h-[32rem] flex-col overflow-hidden rounded-lg border border-gray-200 dark:border-slate-700 bg-white dark:bg-dark-background xl:sticky xl:top-4 xl:max-h-[calc(100vh-2rem)]">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-gray-200 dark:border-slate-700 px-4 py-3 sm:px-6">
          {siteOrg ? (
            <SegmentedControl
              value={previewTab}
              onChange={setPreviewTab}
              options={[
                ...(canPreviewSite ? [{ value: "site" as const, label: "Your site" }] : []),
                ...sampleEvents,
              ]}
            />
          ) : (
            <span className="text-sm font-semibold text-gray-900 dark:text-white">Preview</span>
          )}
          <SegmentedControl
            value={previewScheme}
            onChange={setPreviewScheme}
            options={[
              { value: "light", label: "Light" },
              { value: "dark", label: "Dark" },
            ]}
          />
        </div>
        <div className="min-h-0 flex-1 overflow-auto">
          {siteOrg && previewTab === "site" ? (
            <SitePreview
              key="site"
              org={siteOrg}
              themeName={siteTheme}
              palette={previewPalette}
              scheme={previewScheme}
            />
          ) : siteOrg ? (
            <SitePreview
              key={previewTab}
              org={siteOrg}
              themeName={siteTheme}
              palette={sitePalette}
              eventPalette={showInheritanceToggle ? previewPalette : undefined}
              scheme={previewScheme}
              startPath={`/events/${previewTab}`}
              startLabel={sampleEvents.find((sample) => sample.value === previewTab)?.label}
              fallback={sampleEvent}
            />
          ) : (
            sampleEvent
          )}
        </div>
      </section>
    </div>
  );
}
