"use client";

import SiteThemeSwitcher from "./SiteThemeSwitcher";
import ThemeEditor, { type ThemeEditorValues } from "./ThemeEditor";
import {
  PALETTE_VERSION,
  normalizeHex,
  paletteColourFields,
  upgradeTheme,
  type ThemeFields,
} from "@dance-engine/ui/theme/palette";
import { useAuth } from "@clerk/nextjs";
import { useOrgContext } from "@dance-engine/utils/OrgContext";
import useClerkSWR from "@dance-engine/utils/clerkSWR";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { DanceEngineEntity } from "@dance-engine/ui/types";

type OrgEntity = DanceEngineEntity & {
  theme?: Record<string, unknown>;
  [key: string]: unknown;
};

const baseOrganisationFields = [
  "name",
  "description",
  "organisation",
  "status",
  "account_id",
  "banner",
  "banner_overlay",
  "logo",
  "logo_secondary_url",
  "logo_icon_url",
  "created_at",
  "updated_at",
  "version",
] as const;

/**
 * The saved theme as the editor shows it. A theme saved before the palette is shown in the palette's terms
 * (light background → page, dark background → main section, light surface → card, dark surface → alternate
 * section); saving it then stores it in the new format.
 */
const toEditorValues = (theme: ThemeFields | undefined): ThemeEditorValues => {
  const upgraded = upgradeTheme(theme);
  const values: ThemeEditorValues = { css_vars: typeof upgraded.css_vars === "string" ? upgraded.css_vars : "" };
  paletteColourFields.forEach((field) => {
    values[field] = typeof upgraded[field] === "string" ? upgraded[field] : "";
  });
  return values;
};

const getBaseOrganisationPayload = (entity: OrgEntity) =>
  baseOrganisationFields.reduce<Record<string, unknown>>((payload, field) => {
    const value = entity[field];
    if (value !== undefined) {
      payload[field] = value;
    }
    return payload;
  }, {});

/**
 * Every palette colour, with null for the blank ones: the API removes a field sent as null, so clearing a colour
 * (or a dark-mode value) sticks. palette_version marks the theme as using these fields; the older ones are
 * left in the record (so the previous code still works if rolled back) and ignored from then on.
 */
const buildThemePayload = (values: ThemeEditorValues) => {
  const payload: Record<string, string | number | null> = { palette_version: PALETTE_VERSION };
  paletteColourFields.forEach((field) => {
    payload[field] = normalizeHex(values[field]) ?? null;
  });
  payload.css_vars = values.css_vars?.trim() || null;
  return payload;
};

const invalidColours = (values: ThemeEditorValues) =>
  paletteColourFields.filter((field) => values[field]?.trim() && !normalizeHex(values[field]));

const ThemePageClient = () => {
  const router = useRouter();
  const { activeOrg } = useOrgContext();
  const { getToken } = useAuth();

  const baseUrlEndpoint =
    `${process.env.NEXT_PUBLIC_DANCE_ENGINE_API}/{org}/settings`.replace(
      "/{org}",
      `/${activeOrg || "demo"}`,
    );
  const defaultEntity = useMemo(
    () => ({ entity_type: "ORGANISATION", activeOrg }),
    [activeOrg],
  );
  const { data, error, isLoading } = useClerkSWR(baseUrlEndpoint);

  const [entity, setEntity] = useState<OrgEntity>({ ksuid: "" } as OrgEntity);
  const [themeData, setThemeData] = useState<ThemeEditorValues>(() => toEditorValues(undefined));
  // The theme last picked in the switcher, saved or not, for the preview.
  const [pickedTheme, setPickedTheme] = useState<{ org: string; name: string } | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [saveMessage, setSaveMessage] = useState("");

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const invalid = invalidColours(themeData);
    if (invalid.length) {
      setSaveMessage("Some colours aren't valid: use #rgb or #rrggbb, or leave them blank.");
      return;
    }
    setIsSaving(true);
    setSaveMessage("");

    const storageKey = `${activeOrg}:ORGANISATION#${activeOrg}`;
    const organisationPayload = {
      ...getBaseOrganisationPayload(entity),
      theme: buildThemePayload(themeData),
    };

    try {
      const res = await fetch(baseUrlEndpoint, {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${await getToken()}`,
        },
        body: JSON.stringify({ organisation: organisationPayload }),
      });

      const result = await res.json();
      const previousCache = JSON.parse(
        localStorage.getItem(storageKey) || "{}",
      );

      if (!res.ok) {
        const failedCache = JSON.stringify({
          ...previousCache,
          ...getBaseOrganisationPayload(entity),
          theme: organisationPayload.theme,
          meta: { saved: "failed", updated_at: new Date().toISOString() },
        });
        localStorage.setItem(storageKey, failedCache);
        throw new Error(result.message || "Something went wrong");
      }

      const savedTheme = Object.fromEntries(
        Object.entries(organisationPayload.theme).filter(([, value]) => value !== null),
      ) as ThemeFields;
      const savedData = {
        ...entity,
        theme: savedTheme,
        version: Number(result.organisation.version) + 1,
        meta: { saved: "saved", updated_at: new Date().toISOString() },
      };

      localStorage.setItem(storageKey, JSON.stringify(savedData));
      setEntity(savedData);
      setThemeData(toEditorValues(savedTheme));
      setSaveMessage("Theme saved. Your site shows the new colours within a minute.");
      router.refresh();
    } catch (err) {
      console.error("Error updating organisation theme", err);
      setSaveMessage(err instanceof Error ? err.message : "Unable to save the theme.");
    } finally {
      setIsSaving(false);
    }
  };

  useEffect(() => {
    const remoteEntity = data || defaultEntity;
    const initEntity = { ...remoteEntity.organisation } as OrgEntity;
    setEntity(initEntity);
    setThemeData(toEditorValues(remoteEntity.organisation?.theme as ThemeFields | undefined));
  }, [data, defaultEntity]);

  if (error) {
    console.error(error);
  }

  if (!activeOrg) {
    return "No Active Org";
  }

  if (isLoading || !data) {
    return "Loading...";
  }

  return (
    <div className="w-full">
      <div className="w-full pb-6">
        <h1 className="text-base font-semibold text-gray-900 dark:text-white">Theme</h1>
        <p className="mt-2 text-sm text-gray-700 dark:text-dark-secondary">
          Choose your site&apos;s theme, then fine-tune its colours below. The preview shows your
          choices before you save them.
        </p>
      </div>

      <section className="mb-6 rounded-lg border border-gray-200 dark:border-slate-700 bg-white dark:bg-dark-background p-4 sm:p-6">
        <SiteThemeSwitcher org={activeOrg} onPick={(name) => setPickedTheme({ org: activeOrg, name })} />
      </section>

      <h2 className="pb-4 text-sm font-semibold text-gray-900 dark:text-white">Colours</h2>
      <ThemeEditor
        value={themeData}
        onChange={setThemeData}
        onSubmit={handleSubmit}
        isSaving={isSaving}
        saveMessage={saveMessage}
        siteOrg={activeOrg}
        siteTheme={pickedTheme?.org === activeOrg ? pickedTheme.name : undefined}
      />
    </div>
  );
};

export default ThemePageClient;
