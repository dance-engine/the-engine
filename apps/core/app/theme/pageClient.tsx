"use client";

import SiteThemeSwitcher from "./SiteThemeSwitcher";
import ThemeEditor, {
  colourFields,
  normalizeThemeHex,
  type ThemeEditorValues,
} from "./ThemeEditor";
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

const blankTheme: ThemeEditorValues = {
  colour_primary: "",
  colour_secondary: "",
  colour_background_light: "",
  colour_background_dark: "",
  colour_surface_light: "",
  colour_surface_dark: "",
  css_vars: "",
};

const normalizeIncomingTheme = (theme: Record<string, unknown>) => {
  const normalized = { ...theme };

  if (
    normalized.colour_background_light === undefined &&
    normalized.colour_background_alt !== undefined
  ) {
    normalized.colour_background_light = normalized.colour_background_alt;
  }

  if (
    normalized.colour_background_dark === undefined &&
    normalized.colour_background !== undefined
  ) {
    normalized.colour_background_dark = normalized.colour_background;
  }

  return normalized;
};

const getBaseOrganisationPayload = (entity: OrgEntity) =>
  baseOrganisationFields.reduce<Record<string, unknown>>((payload, field) => {
    const value = entity[field];
    if (value !== undefined) {
      payload[field] = value;
    }
    return payload;
  }, {});

const buildThemePayload = (values: ThemeEditorValues) => {
  const payload: Record<string, string> = {};

  colourFields.forEach((field) => {
    const normalized = normalizeThemeHex(values[field]);
    if (normalized) {
      payload[field] = normalized;
    }
  });

  const cssVars = values.css_vars?.trim() ?? "";
  if (cssVars) {
    payload.css_vars = cssVars;
  }

  return payload;
};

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
  const [themeData, setThemeData] = useState<ThemeEditorValues>(blankTheme);
  const [isSaving, setIsSaving] = useState(false);

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setIsSaving(true);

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

      const savedTheme = organisationPayload.theme as ThemeEditorValues;
      const savedData = {
        ...entity,
        theme: savedTheme,
        version: Number(result.organisation.version) + 1,
        meta: { saved: "saved", updated_at: new Date().toISOString() },
      };

      localStorage.setItem(storageKey, JSON.stringify(savedData));
      setEntity(savedData);
      setThemeData({
        ...blankTheme,
        ...savedTheme,
      });
      router.refresh();
    } catch (err) {
      console.error("Error updating organisation theme", err);
    } finally {
      setIsSaving(false);
    }
  };

  useEffect(() => {
    const remoteEntity = data || defaultEntity;
    const initEntity = { ...remoteEntity.organisation } as OrgEntity;
    const nextTheme = normalizeIncomingTheme(
      (remoteEntity.organisation?.theme || {}) as Record<string, unknown>,
    );

    setEntity(initEntity);
    setThemeData({
      ...blankTheme,
      ...Object.fromEntries(
        Object.entries(nextTheme).map(([key, value]) => [key, String(value)]),
      ),
    });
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
          Choose your site&apos;s theme, then fine-tune its colours below.
        </p>
      </div>

      <section className="mb-6 rounded-lg border border-gray-200 dark:border-slate-700 bg-white dark:bg-dark-background p-4 sm:p-6">
        <SiteThemeSwitcher org={activeOrg} />
      </section>

      <h2 className="pb-4 text-sm font-semibold text-gray-900 dark:text-white">Colours</h2>
      <ThemeEditor
        value={themeData}
        onChange={setThemeData}
        onSubmit={handleSubmit}
        isSaving={isSaving}
      />
    </div>
  );
};

export default ThemePageClient;
