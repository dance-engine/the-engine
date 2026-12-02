"use client";

import { useEffect, useMemo, useState } from "react";
import { useAuth } from "@clerk/nextjs";
import { useRouter } from "next/navigation";
import type { EventResponseType, EventThemeType } from "@dance-engine/schemas/events";
import EventThemeInput from "@dance-engine/ui/form/fields/EventThemeInput";
import { useOrgContext } from "@dance-engine/utils/OrgContext";
import useClerkSWR from "@dance-engine/utils/clerkSWR";

const EventThemePageClient = ({ ksuid }: { ksuid: string }) => {
  const router = useRouter();
  const { activeOrg } = useOrgContext();
  const { getToken } = useAuth();
  const eventApiUrl = useMemo(
    () =>
      `${process.env.NEXT_PUBLIC_DANCE_ENGINE_API}/${activeOrg || "demo"}/events/${ksuid}`,
    [activeOrg, ksuid],
  );
  const { data, error, isLoading, mutate } = useClerkSWR(eventApiUrl);
  const event = data?.event as EventResponseType | undefined;
  const [theme, setTheme] = useState<EventThemeType>({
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
    return <p className="w-full text-sm text-red-700">Unable to load this event.</p>;
  }

  if (isLoading || !event) {
    return <p className="w-full text-sm text-gray-600">Loading event theme…</p>;
  }

  return (
    <form onSubmit={handleSave} className="w-full max-w-3xl space-y-4">
      <p className="text-sm text-gray-600">{event.name}</p>
      <EventThemeInput value={theme} onChange={setTheme} />
      <div className="flex items-center gap-4">
        <button
          type="submit"
          disabled={isSaving}
          className="rounded-md bg-dark-background px-4 py-2 text-sm font-semibold text-white shadow-sm hover:bg-dark-highlight disabled:cursor-not-allowed disabled:opacity-60"
        >
          {isSaving ? "Saving…" : "Save Theme"}
        </button>
        {saveMessage ? (
          <p role="status" className="text-sm text-gray-700">
            {saveMessage}
          </p>
        ) : null}
      </div>
    </form>
  );
};

export default EventThemePageClient;
