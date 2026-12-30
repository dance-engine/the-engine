"use client";

import { useEffect, useMemo, useState } from "react";
import { useAuth } from "@clerk/nextjs";
import { useRouter } from "next/navigation";
import type { EventResponseType } from "@dance-engine/schemas/events";
import { useOrgContext } from "@dance-engine/utils/OrgContext";
import useClerkSWR from "@dance-engine/utils/clerkSWR";
import ThemeEditor, { type ThemeEditorValues } from "../../../theme/ThemeEditor";
import {
  PALETTE_VERSION,
  normalizeHex,
  paletteColourFields,
  upgradeTheme,
  type ThemeFields,
} from "@dance-engine/ui/theme/palette";

/** The event's saved theme for the editor, in the palette's terms even if it was saved before the palette. */
const toEditorValues = (theme: ThemeFields | undefined): ThemeEditorValues => {
  const upgraded = upgradeTheme(theme);
  const values: ThemeEditorValues = {
    inherit_organisation_theme: theme?.inherit_organisation_theme !== false,
    css_vars: typeof upgraded.css_vars === "string" ? upgraded.css_vars : "",
  };
  paletteColourFields.forEach((field) => {
    values[field] = typeof upgraded[field] === "string" ? upgraded[field] : "";
  });
  return values;
};

/** The event's theme as saved: the whole map is replaced, so blank colours are simply left out. */
const buildEventTheme = (values: ThemeEditorValues) => {
  const theme: Record<string, string | number | boolean> = {
    palette_version: PALETTE_VERSION,
    inherit_organisation_theme: values.inherit_organisation_theme !== false,
  };
  paletteColourFields.forEach((field) => {
    const colour = normalizeHex(values[field]);
    if (colour) theme[field] = colour;
  });
  if (values.css_vars?.trim()) theme.css_vars = values.css_vars.trim();
  return theme;
};

const EventThemePageClient = ({ ksuid }: { ksuid: string }) => {
  const router = useRouter();
  const { activeOrg } = useOrgContext();
  const { getToken } = useAuth();
  const eventApiUrl = useMemo(
    () =>
      `${process.env.NEXT_PUBLIC_DANCE_ENGINE_API}/${activeOrg || "demo"}/events/${ksuid}`,
    [activeOrg, ksuid],
  );
  const orgSettingsUrl = useMemo(
    () =>
      activeOrg
        ? `${process.env.NEXT_PUBLIC_DANCE_ENGINE_API}/${activeOrg}/settings`
        : null,
    [activeOrg],
  );
  const { data, error, isLoading, mutate } = useClerkSWR(eventApiUrl);
  const { data: orgSettingsData } = useClerkSWR(orgSettingsUrl);
  const event = data?.event as EventResponseType | undefined;
  const inheritedTheme = (orgSettingsData?.organisation?.theme || {}) as ThemeFields;
  const [theme, setTheme] = useState<ThemeEditorValues>(() => toEditorValues(undefined));
  const [isSaving, setIsSaving] = useState(false);
  const [saveMessage, setSaveMessage] = useState("");

  useEffect(() => {
    if (event) {
      setTheme(toEditorValues(event.theme as ThemeFields | undefined));
    }
  }, [event]);

  const handleSave = async (formEvent: React.FormEvent<HTMLFormElement>) => {
    formEvent.preventDefault();
    if (!event?.ksuid || !event.name) return;
    if (paletteColourFields.some((field) => theme[field]?.trim() && !normalizeHex(theme[field]))) {
      setSaveMessage("Some colours aren't valid: use #rgb or #rrggbb, or leave them blank.");
      return;
    }

    setIsSaving(true);
    setSaveMessage("");

    try {
      const response = await fetch(eventApiUrl, {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${await getToken()}`,
        },
        body: JSON.stringify({
          event: {
            ksuid: event.ksuid,
            name: event.name,
            version: event.version,
            theme: buildEventTheme(theme),
          },
        }),
      });
      const result = await response.json();
      if (!response.ok) {
        throw new Error(result.message || "Unable to save the event theme.");
      }

      await mutate();
      setSaveMessage("Theme saved.");
      router.refresh();
    } catch (saveError) {
      setSaveMessage(
        saveError instanceof Error
          ? saveError.message
          : "Unable to save the event theme.",
      );
    } finally {
      setIsSaving(false);
    }
  };

  if (error) {
    return (
      <p className="w-full text-sm text-red-700 dark:text-red-300">
        Unable to load this event.
      </p>
    );
  }

  if (isLoading || !event) {
    return <p className="w-full text-sm text-gray-600 dark:text-dark-secondary">Loading event theme…</p>;
  }

  return (
    <div className="w-full space-y-4">
      <p className="text-sm text-gray-600 dark:text-dark-secondary">{event.name}</p>
      <ThemeEditor
        value={theme}
        onChange={setTheme}
        onSubmit={handleSave}
        isSaving={isSaving}
        inheritedTheme={inheritedTheme}
        showInheritanceToggle
        siteOrg={activeOrg || undefined}
        saveMessage={saveMessage}
      />
    </div>
  );
};

export default EventThemePageClient;
