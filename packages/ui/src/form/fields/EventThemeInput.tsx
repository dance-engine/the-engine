"use client";

import type { EventThemeType } from "@dance-engine/schemas/events";

const colourFields = [
  ["colour_primary", "Primary"],
  ["colour_secondary", "Secondary"],
  ["colour_background_light", "Light background"],
  ["colour_background_dark", "Dark background"],
  ["colour_surface_light", "Light surface"],
  ["colour_surface_dark", "Dark surface"],
] as const;

export default function EventThemeInput({
  value,
  onChange,
}: {
  value?: EventThemeType;
  onChange: (value: EventThemeType) => void;
}) {
  const theme: EventThemeType = value || { inherit_organisation_theme: true };
  const update = <K extends keyof EventThemeType>(
    field: K,
    fieldValue: EventThemeType[K],
  ) =>
    onChange({
      ...theme,
      inherit_organisation_theme: theme.inherit_organisation_theme !== false,
      [field]: fieldValue,
    });

  return (
    <fieldset className="space-y-4 rounded-md border border-gray-200 p-4">
      <legend className="px-1 text-sm font-semibold text-gray-800">
        Event theme
      </legend>
      <label className="flex items-start gap-2 text-sm text-gray-700">
        <input
          type="checkbox"
          checked={theme.inherit_organisation_theme !== false}
          onChange={(event) => update("inherit_organisation_theme", event.target.checked)}
          className="mt-0.5"
        />
        <span>
          <span className="block font-medium">
            Inherit missing values from the organisation theme
          </span>
          <span className="text-gray-500">
            Turn this off to use the event theme on its own, with default values
            for anything left blank.
          </span>
        </span>
      </label>
      <div className="grid gap-3 sm:grid-cols-2">
        {colourFields.map(([field, label]) => (
          <label key={field} className="space-y-1 text-sm text-gray-700">
            <span className="block font-medium">{label}</span>
            <input
              type="text"
              value={theme[field] || ""}
              onChange={(event) => update(field, event.target.value)}
              placeholder="#000000"
              className="w-full rounded-md border border-gray-300 px-3 py-2 font-mono"
            />
          </label>
        ))}
      </div>
      <label className="block space-y-1 text-sm text-gray-700">
        <span className="block font-medium">CSS variables</span>
        <textarea
          value={theme.css_vars || ""}
          onChange={(event) => update("css_vars", event.target.value)}
          rows={4}
          className="w-full rounded-md border border-gray-300 px-3 py-2 font-mono"
        />
      </label>
    </fieldset>
  );
}
