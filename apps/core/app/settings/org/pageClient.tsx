"use client";

import type { ReactNode } from "react";
import Link from "next/link";
import DynamicForm from "@dance-engine/ui/form/DynamicForm";
import {
  organisationSchema,
  organisationMetadata,
} from "@dance-engine/schemas/organisation";
import { FieldValues } from "react-hook-form";
import { useOrgContext } from "@dance-engine/utils/OrgContext";
import { useAuth, useUser } from "@clerk/nextjs";
import { CHECKOUT_VERSION } from "@dance-engine/schemas/checkoutVersion";
import { isSuperAdmin } from "../../lib/isSuperAdmin";
import { useRouter } from "next/navigation";
import useClerkSWR from "@dance-engine/utils/clerkSWR";
import { useEffect, useMemo, useState } from "react";
import { labelFromSnake } from "@dance-engine/utils/textHelpers";
import { DanceEngineEntity } from "@dance-engine/ui/types";

type OrgEntity = DanceEngineEntity & {
  theme?: Record<string, unknown>;
  [key: string]: unknown;
};

type SectionConfig = {
  key: "details" | "branding" | "payments" | "system";
  title: string;
  description: string;
  fields: string[];
  editable?: boolean;
  editLabel?: string;
  href?: string;
  linkLabel?: string;
};

const detailFields = [
  "name",
  "description",
  "organisation",
  "status",
  "whatsapp_join_url",
  "single_page_site",
] as const;
// Where the organisation's payments go and which checkout its sites show: only super admins change these (the API
// refuses anyone else), but everyone who edits the organisation sends them back unchanged with each save.
const paymentFields = ["account_id", "checkout_version", "checkout_ui_mode"] as const;
const brandingFields = [
  "banner",
  "banner_overlay",
  "logo",
  "logo_secondary_url",
  "logo_icon_url",
] as const;
const systemFields = ["created_at", "updated_at", "version"] as const;
const editableBaseFields = [
  ...detailFields,
  ...paymentFields,
  ...brandingFields,
  ...systemFields,
] as const;

const sections: SectionConfig[] = [
  {
    key: "details",
    title: "Organisation Details",
    description: "Core information about the organisation itself.",
    fields: [...detailFields],
    editable: true,
    editLabel: "Edit details",
  },
  {
    key: "payments",
    title: "Payments & Checkout",
    description: "The organisation's Stripe account, which checkout its sites show and where buyers pay in it. Only super admins can change these.",
    fields: [...paymentFields],
    editLabel: "Edit payments",
  },
  {
    key: "branding",
    title: "Brand Assets",
    description: "Images and visual assets used across the product.",
    fields: [...brandingFields],
    editable: true,
    editLabel: "Edit assets",
  },
  {
    key: "system",
    title: "System",
    description: "Read-only metadata for this organisation record.",
    fields: [...systemFields],
  },
];

const detailSchema = organisationSchema.pick({
  name: true,
  description: true,
  organisation: true,
  status: true,
  whatsapp_join_url: true,
  single_page_site: true,
});

const brandingSchema = organisationSchema.pick({
  banner: true,
  banner_overlay: true,
  logo: true,
  logo_secondary_url: true,
  logo_icon_url: true,
});

const paymentsSchema = organisationSchema.pick({
  account_id: true,
  checkout_version: true,
  checkout_ui_mode: true,
});

// "legacy" (or nothing) is the checkout from before CHECKOUT_VERSION: anything but CHECKOUT_VERSION is.
const checkoutVersionOptions = [
  { value: "legacy", label: "Legacy: the checkout from before 2026-12-18" },
  { value: CHECKOUT_VERSION, label: `${CHECKOUT_VERSION}: cart and checkout pages` },
];

// Where buyers pay in the 2026-12-18 checkout. Nothing set is "embedded".
const checkoutUiModeOptions = [
  { value: "embedded", label: "In the page: Stripe's payment form inside the site's checkout" },
  { value: "hosted", label: "On Stripe: buyers go to Stripe's own checkout page to pay" },
];

const sectionSchemas = {
  details: detailSchema,
  payments: paymentsSchema,
  branding: brandingSchema,
};

const sectionMetadata = {
  details: {
    description: organisationMetadata.description,
    organisation: organisationMetadata.organisation,
    whatsapp_join_url: organisationMetadata.whatsapp_join_url,
    single_page_site: organisationMetadata.single_page_site,
  },
  payments: {
    // Not once-only here, as it is in onboarding: a super admin can move the organisation to another account.
    account_id: {},
    checkout_version: { selectField: true, selectOptions: checkoutVersionOptions },
    checkout_ui_mode: { selectField: true, selectOptions: checkoutUiModeOptions },
  },
  branding: {
    banner: organisationMetadata.banner,
    banner_overlay: organisationMetadata.banner_overlay,
    logo: organisationMetadata.logo,
    logo_secondary_url: organisationMetadata.logo_secondary_url,
    logo_icon_url: organisationMetadata.logo_icon_url,
  },
};

const isImageField = (field: string) =>
  field === "banner" || field.includes("logo");

const formatFieldValue = (field: string, value: unknown) => {
  if (field === "checkout_version") {
    const option = checkoutVersionOptions.find((candidate) => candidate.value === (value === CHECKOUT_VERSION ? value : "legacy"));
    return <span className="text-gray-900 dark:text-white">{option?.label}</span>;
  }

  if (field === "checkout_ui_mode") {
    const option = checkoutUiModeOptions.find((candidate) => candidate.value === (value === "hosted" ? value : "embedded"));
    return <span className="text-gray-900 dark:text-white">{option?.label}</span>;
  }

  if (value === undefined || value === null || value === "") {
    return <span className="text-gray-400 dark:text-gray-500">Not set</span>;
  }

  if (
    typeof value === "string" &&
    (field === "created_at" || field === "updated_at")
  ) {
    const date = new Date(value);
    if (!Number.isNaN(date.getTime())) {
      return date.toLocaleString();
    }
  }

  if (field === "css_vars" && typeof value === "string") {
    return (
      <pre className="whitespace-pre-wrap rounded-md bg-gray-50 dark:bg-white/5 p-3 text-xs text-gray-700 dark:text-dark-secondary">
        {value}
      </pre>
    );
  }

  if (typeof value === "string" && value.startsWith("http")) {
    return (
      <div className="space-y-3">
        {isImageField(field) ? (
          <img
            src={value}
            alt={labelFromSnake(field)}
            className="max-h-32 rounded-md border border-gray-200 dark:border-slate-700 object-contain"
          />
        ) : null}
        <Link
          href={value}
          target="_blank"
          className="text-sm text-blue-600 dark:text-blue-400 underline underline-offset-2 break-all"
        >
          Link to asset
        </Link>
      </div>
    );
  }

  if (typeof value === "boolean") {
    return <span className="text-gray-900 dark:text-white">{value ? "Yes" : "No"}</span>;
  }

  if (field === "description" && typeof value === "string") {
    return (
      <div
        className="prose prose-sm max-w-none text-gray-900 dark:text-white"
        dangerouslySetInnerHTML={{ __html: value }}
      />
    );
  }

  return <span className="text-gray-900 dark:text-white break-words">{String(value)}</span>;
};

const getBaseOrganisationPayload = (
  entity: OrgEntity,
  updates: FieldValues,
) => {
  const mergedEntity = {
    ...entity,
    ...updates,
  };

  return editableBaseFields.reduce<Record<string, unknown>>(
    (payload, field) => {
      const value = mergedEntity[field];
      if (value !== undefined) {
        payload[field] = value;
      }
      return payload;
    },
    {},
  );
};

const SettingsSection = ({
  section,
  values,
  isEditing,
  onEdit,
  onCancel,
  children,
}: {
  section: SectionConfig;
  values: Record<string, unknown>;
  isEditing: boolean;
  onEdit?: () => void;
  onCancel?: () => void;
  children?: ReactNode;
}) => (
  <section className="overflow-hidden rounded-lg border border-gray-200 dark:border-slate-700 bg-white dark:bg-dark-background">
    <div className="flex flex-col gap-4 border-b border-gray-200 dark:border-slate-700 px-4 py-4 sm:flex-row sm:items-start sm:justify-between sm:px-6">
      <div>
        <h2 className="text-base font-semibold text-gray-900 dark:text-white">
          {section.title}
        </h2>
        <p className="mt-1 text-sm text-gray-700 dark:text-dark-secondary">{section.description}</p>
      </div>
      {section.editable ? (
        isEditing ? (
          <button
            type="button"
            onClick={onCancel}
            className="rounded-md border border-gray-300 dark:border-slate-600 px-3 py-2 text-sm font-semibold text-gray-700 dark:text-dark-secondary hover:bg-gray-50 dark:hover:bg-white/5"
          >
            Cancel
          </button>
        ) : (
          <button
            type="button"
            onClick={onEdit}
            className="rounded-md bg-dark-background px-3 py-2 text-sm font-semibold text-white hover:bg-dark-highlight"
          >
            {section.editLabel || "Edit"}
          </button>
        )
      ) : section.href ? (
        <Link
          href={section.href}
          className="rounded-md bg-dark-background px-3 py-2 text-sm font-semibold text-white hover:bg-dark-highlight"
        >
          {section.linkLabel || "Open"}
        </Link>
      ) : null}
    </div>

    {isEditing ? (
      <div className="px-4 py-4 sm:px-6">{children}</div>
    ) : (
      <dl className="divide-y divide-gray-200 dark:divide-slate-700">
        {section.fields.map((field) => (
          <div
            key={field}
            className="px-4 py-4 sm:grid sm:grid-cols-3 sm:gap-4 sm:px-6"
          >
            <dt className="text-sm font-medium text-gray-700 dark:text-dark-secondary">
              {labelFromSnake(field)}
            </dt>
            <dd className="mt-1 text-sm sm:col-span-2 sm:mt-0">
              {formatFieldValue(field, values[field])}
            </dd>
          </div>
        ))}
      </dl>
    )}
  </section>
);

const OrgPageClient = ({ ksuid }: { ksuid?: string }) => {
  const router = useRouter();
  const { activeOrg } = useOrgContext();
  const { getToken } = useAuth();
  const { user } = useUser();
  const superAdmin = isSuperAdmin(user?.publicMetadata);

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
  const [editingSection, setEditingSection] = useState<
    SectionConfig["key"] | null
  >(null);
  const [saveError, setSaveError] = useState("");

  const editSection = (section: SectionConfig["key"] | null) => {
    setSaveError("");
    setEditingSection(section);
  };

  const handleSubmit = async (formData: FieldValues) => {
    const { _meta, ...cleanedData } = formData;
    const organisationPayload = getBaseOrganisationPayload(entity, cleanedData);
    const storageKey = `${activeOrg}:ORGANISATION#${activeOrg}`;
    setSaveError("");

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
          ...organisationPayload,
          meta: { saved: "failed", updated_at: new Date().toISOString() },
        });
        localStorage.setItem(storageKey, failedCache);
        throw new Error(
          res.status === 409
            ? "These settings have changed since you opened this page, so yours weren't saved. Copy anything you want to keep, then reload the page and try again."
            : result.message || "Something went wrong",
        );
      }

      const savedData = {
        ...entity,
        ...organisationPayload,
        version: Number(result.organisation.version) + 1,
        meta: { saved: "saved", updated_at: new Date().toISOString() },
      };

      localStorage.setItem(storageKey, JSON.stringify(savedData));
      setEntity(savedData);
      setEditingSection(null);
      router.refresh();
    } catch (err) {
      console.error("Error updating organisation", err);
      setSaveError(err instanceof Error ? err.message : "Unable to save the settings.");
    }
  };

  useEffect(() => {
    const blankEntity = {
      entity_type: "ORGANTISATION",
      ksuid,
      version: 1,
    } as OrgEntity;
    const remoteEntity = data || defaultEntity;
    const initEntity = { ...blankEntity, ...remoteEntity.organisation };
    setEntity(initEntity);
  }, [data, defaultEntity, ksuid]);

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
      <div className="sm:flex sm:items-start sm:justify-between w-full pb-6">
        <div className="sm:flex-auto">
          <h1 className="text-base font-semibold text-gray-900 dark:text-white">
            Organisation Settings
          </h1>
          <p className="mt-2 text-sm text-gray-700 dark:text-dark-secondary">
            Manage your organisation&apos;s details and brand assets. Colours and
            site theme are on the{" "}
            <Link href="/theme" className="font-semibold text-cerise-on-light hover:underline">
              Theme
            </Link>{" "}
            page.
          </p>
        </div>
      </div>

      <div className="space-y-6">
        {sections
          .map((section) => (section.key === "payments" ? { ...section, editable: superAdmin } : section))
          .map((section) => {
          const isEditing = editingSection === section.key;
          const sectionValues = entity as Record<string, unknown>;

          return (
            <SettingsSection
              key={section.key}
              section={section}
              values={sectionValues}
              isEditing={isEditing}
              onEdit={
                section.editable
                  ? () => editSection(section.key)
                  : undefined
              }
              onCancel={
                section.editable ? () => editSection(null) : undefined
              }
            >
              {section.key === "details" || section.key === "payments" || section.key === "branding" ? (
                <>
                  <DynamicForm
                    schema={sectionSchemas[section.key]}
                    {...(activeOrg ? { orgSlug: activeOrg } : {})}
                    metadata={sectionMetadata[section.key]}
                    onSubmit={handleSubmit}
                    persistKey={entity}
                    data={entity}
                  />
                  {saveError ? (
                    <p className="mt-3 text-sm text-red-700 dark:text-red-300" role="alert">
                      {saveError}
                    </p>
                  ) : null}
                </>
              ) : null}
            </SettingsSection>
          );
        })}

        <section className="overflow-hidden rounded-lg border border-red-200 dark:border-red-500/30 bg-white dark:bg-dark-background">
          <div className="flex flex-col gap-4 border-b border-red-200 dark:border-red-500/30 px-4 py-4 sm:flex-row sm:items-start sm:justify-between sm:px-6">
            <div>
              <h2 className="text-base font-semibold text-red-700 dark:text-red-300">Danger Zone</h2>
              <p className="mt-1 text-sm text-red-700 dark:text-red-300">
                Permanently remove this organisation and all associated data.
              </p>
            </div>
            <Link
              href="/admin/onboarding/delete"
              className="rounded-md bg-red-700 px-3 py-2 text-sm font-semibold text-white hover:bg-red-800"
            >
              Delete my organisation
            </Link>
          </div>
          <div className="px-4 py-4 text-sm text-gray-700 dark:text-dark-secondary sm:px-6">
            Stripe account closure is managed separately and this action cannot be undone.
          </div>
        </section>
      </div>
    </div>
  );
};

export default OrgPageClient;
