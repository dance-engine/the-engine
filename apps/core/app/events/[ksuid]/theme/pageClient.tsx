"use client";

import { useEffect, useMemo, useState } from "react";
import { useAuth } from "@clerk/nextjs";
import { useRouter } from "next/navigation";
import type { EventResponseType } from "@dance-engine/schemas/events";
import { useOrgContext } from "@dance-engine/utils/OrgContext";
import useClerkSWR from "@dance-engine/utils/clerkSWR";
import ThemeEditor, { type ThemeEditorValues } from "../../../theme/ThemeEditor";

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
  const inheritedTheme = (
    orgSettingsData?.organisation?.theme || {}
  ) as ThemeEditorValues;
  const [theme, setTheme] = useState<ThemeEditorValues>({
    inherit_organisation_theme: true,
  });
  const [isSaving, setIsSaving] = useState(false);
  const [saveMessage, setSaveMessage] = useState("");

  useEffect(() => {
    if (event) {
      setTheme(event.theme || { inherit_organisation_theme: true });
    }
  }, [event]);

  const handleSave = async (formEvent: React.FormEvent<HTMLFormElement>) => {
    formEvent.preventDefault();
    if (!event?.ksuid || !event.name) return;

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
            theme,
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
        saveMessage={saveMessage}
      />
    </div>
  );
};

export default EventThemePageClient;
