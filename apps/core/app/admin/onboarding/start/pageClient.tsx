"use client";

import DynamicForm from "@dance-engine/ui/form/DynamicForm";
import { organisationSchema } from "@dance-engine/schemas/organisation";
import type { OrgSoloSettings } from "@dance-engine/utils/solo-edge-config-write";
import { useAuth } from "@clerk/nextjs";
import { useRouter } from "next/navigation";
import { useCallback, useMemo, useState } from "react";
import type { FieldValues, UseFormSetValue } from "react-hook-form";
import ProvisioningProgress from "./ProvisioningProgress";

const onboardingSchema = organisationSchema
  .pick({
    name: true,
    description: true,
    organisation: true,
    account_id: true,
    status: true,
  })
  .extend({
    // Not part of the organisation record: saved to the solo Edge Config after the org is created.
    // Built from the schema's own optional string/boolean fields, as core doesn't depend on zod directly.
    domain: organisationSchema.shape.account_id.describe(
      "Website domain, e.g. example.com (optional, can be added later)",
    ),
    include_www: organisationSchema.shape.single_page_site.describe(
      "Also add the www. version of the domain",
    ),
  });

const onboardingMetadata = {
  description: { richText: true },
  account_id: { onceOnly: true },
};

const slugifyOrganisation = (value: string) =>
  value
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");

/** Turns a pasted URL or hostname ("https://www.Example.com/about") into a bare hostname. */
const toHostname = (value: string) =>
  value
    .trim()
    .toLowerCase()
    .replace(/^[a-z]+:\/\//, "")
    .replace(/[/?#].*$/, "")
    .replace(/:\d+$/, "")
    .replace(/\.$/, "");

const isValidHostname = (value: string) => /^[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(value);

/** The hostnames to save for the domain field: the domain, plus its www. version if asked for. */
const domainsFromForm = (domain: string, includeWww: boolean): string[] => {
  const host = toHostname(domain);
  if (!host) return [];
  if (!includeWww) return [host];
  const bare = host.startsWith("www.") ? host.slice(4) : host;
  return [bare, `www.${bare}`];
};

/**
 * Adds domains to the org's slice of the solo Edge Config (via the core app's API),
 * keeping any the org already has. Returns the org's domains after the write.
 */
const addOrgDomains = async (organisation: string, domains: string[]): Promise<string[]> => {
  const endpoint = `/api/solo-config/${organisation}`;

  const current = await fetch(endpoint, { cache: "no-store" });
  const currentPayload = await current.json().catch(() => ({}));
  if (!current.ok) {
    throw new Error(currentPayload?.error ?? `Failed to load domains (${current.status})`);
  }
  const existing = (currentPayload as OrgSoloSettings).domains ?? [];

  const res = await fetch(endpoint, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ area: "domains", value: [...new Set([...existing, ...domains])] }),
  });
  const payload = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(payload?.error ?? `Failed to save domains (${res.status})`);
  }
  return (payload as OrgSoloSettings).domains ?? domains;
};

const extractApiErrorMessage = (
  payload: unknown,
  fallback: string,
) => {
  if (!payload || typeof payload !== "object") {
    return fallback;
  }

  const record = payload as Record<string, unknown>;
  const parts = [record.message, record.error]
    .filter((value): value is string => typeof value === "string" && value.trim().length > 0)
    .map((value) => value.trim());

  if (Array.isArray(record.errors)) {
    for (const entry of record.errors) {
      if (typeof entry === "string" && entry.trim()) {
        parts.push(entry.trim());
      } else if (
        entry &&
        typeof entry === "object" &&
        typeof (entry as Record<string, unknown>).message === "string"
      ) {
        parts.push(String((entry as Record<string, unknown>).message).trim());
      }
    }
  }

  if (parts.length === 0) {
    return fallback;
  }

  return Array.from(new Set(parts)).join(" ");
};

const OnboardingStartPageClient = () => {
  const router = useRouter();
  const { getToken } = useAuth();

  const initialData = useMemo(
    () => ({
      entity_type: "ORGANISATION",
      ksuid: "new-onboarding-org",
      name: "",
      description: "",
      organisation: "",
      account_id: "",
      status: "setup",
      version: 1,
      domain: "",
      include_www: true,
    }),
    [],
  );

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");
  const [successMessage, setSuccessMessage] = useState("");
  const [createdSlug, setCreatedSlug] = useState("");
  const [savedDomains, setSavedDomains] = useState<string[]>([]);

  const handleFormValuesChange = useCallback(
    ({
      values,
      dirtyFields,
      setValue,
    }: {
      values: FieldValues;
      dirtyFields: Partial<Record<string, unknown>>;
      setValue: UseFormSetValue<FieldValues>;
    }) => {
      const organisationWasEdited = Object.prototype.hasOwnProperty.call(
        dirtyFields,
        "organisation",
      );

      if (organisationWasEdited) {
        return;
      }

      const nameValue = String(values.name || "");
      const nextSlug = slugifyOrganisation(nameValue);
      const currentSlug = String(values.organisation || "");

      if (nextSlug !== currentSlug) {
        setValue("organisation", nextSlug, {
          shouldDirty: false,
          shouldValidate: true,
          shouldTouch: false,
        });
      }
    },
    [],
  );

  const handleSubmit = async (formData: FieldValues) => {
    if (isSubmitting) {
      return;
    }

    const { _meta, domain, include_www, ...cleanedData } = formData;
    const organisation = slugifyOrganisation(
      String(cleanedData.organisation || ""),
    );

    if (!organisation) {
      setErrorMessage("Organisation slug is required.");
      setSuccessMessage("");
      return;
    }

    // Checked before anything is created, so a typo doesn't leave the org half set up.
    const domains = domainsFromForm(String(domain || ""), include_www !== false);
    const invalidDomain = domains.find((entry) => !isValidHostname(entry));
    if (invalidDomain) {
      setErrorMessage(`"${String(domain).trim()}" isn't a valid domain, e.g. example.com`);
      setSuccessMessage("");
      return;
    }

    setErrorMessage("");
    setSuccessMessage("");
    setCreatedSlug("");
    setSavedDomains([]);
    setIsSubmitting(true);

    try {
      const res = await fetch(
        `${process.env.NEXT_PUBLIC_DANCE_ENGINE_API}/organisations`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${await getToken()}`,
          },
          body: JSON.stringify({
            organisation: {
              ...cleanedData,
              organisation,
            },
          }),
        },
      );

      const result = await res.json().catch(() => ({}));

      if (!res.ok) {
        throw new Error(
          extractApiErrorMessage(
            result,
            `Failed to start organisation setup (${res.status})`,
          ),
        );
      }

      setCreatedSlug(organisation);
      setSuccessMessage(
        extractApiErrorMessage(
          result,
          "Organisation setup has been initiated. AWS provisioning is now in progress.",
        ),
      );

      if (domains.length > 0) {
        try {
          setSavedDomains(await addOrgDomains(organisation, domains));
        } catch (domainError) {
          setErrorMessage(
            `The organisation was created, but its domain wasn't saved: ${
              domainError instanceof Error ? domainError.message : String(domainError)
            }`,
          );
        }
      }

      router.refresh();
    } catch (error) {
      setErrorMessage(
        error instanceof Error
          ? error.message
          : "Unable to start organisation setup",
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="w-full max-w-4xl py-2">
      <div className="sm:flex sm:items-start sm:justify-between w-full pb-6">
        <div className="sm:flex-auto">
          <p className="text-sm font-medium text-gray-500 dark:text-gray-400">Admin / Onboarding</p>
          <h1 className="mt-2 text-base font-semibold text-gray-900 dark:text-white">
            Start Organisation Setup
          </h1>
          <p className="mt-2 text-sm text-gray-700 dark:text-dark-secondary">
            Create a new organisation record and kick off the provisioning flow.
          </p>
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <section className="rounded-lg border border-gray-200 dark:border-slate-700 bg-white dark:bg-dark-background p-4 sm:p-6">
          {successMessage ? (
            <div className="mb-4 rounded-md border border-green-200 dark:border-green-500/30 bg-green-50 dark:bg-green-500/10 px-4 py-3 text-sm text-green-800 dark:text-green-300">
              <p className="font-semibold">Setup started</p>
              <p>{successMessage}</p>
              {createdSlug ? (
                <p className="mt-1">Organisation slug: {createdSlug}</p>
              ) : null}
              {savedDomains.length > 0 ? (
                <p className="mt-1">
                  Domains saved to Edge Config: {savedDomains.join(", ")}. Add them to the solo
                  Vercel project and point their DNS at Vercel.
                </p>
              ) : null}
            </div>
          ) : null}

          {errorMessage ? (
            <div className="mb-4 rounded-md border border-red-200 dark:border-red-500/30 bg-red-50 dark:bg-red-500/10 px-4 py-3 text-sm text-red-700 dark:text-red-300">
              {errorMessage}
            </div>
          ) : null}

          <div
            className={isSubmitting ? "pointer-events-none opacity-60" : ""}
            aria-disabled={isSubmitting}
          >
            <DynamicForm
              schema={onboardingSchema}
              metadata={onboardingMetadata}
              onSubmit={handleSubmit}
              onValuesChange={handleFormValuesChange}
              persistKey={initialData}
              data={initialData}
            />
          </div>

          {isSubmitting ? (
            <p className="mt-3 text-sm text-gray-500 dark:text-gray-400">Submitting onboarding request…</p>
          ) : null}

        </section>

        <aside className="rounded-lg border border-gray-200 dark:border-slate-700 bg-white dark:bg-dark-background p-4 sm:p-6">
          <h2 className="text-sm font-semibold text-gray-900 dark:text-white">Provisioning</h2>
          {createdSlug ? (
            <ProvisioningProgress
              organisationId={createdSlug}
              apiBaseUrl={process.env.NEXT_PUBLIC_DANCE_ENGINE_API}
              getToken={getToken}
            />
          ) : (
            <p className="mt-3 text-sm text-gray-600 dark:text-dark-secondary">
              Submit the form to start organisation setup and view live CloudFormation progress here.
            </p>
          )}
        </aside>
      </div>
    </div>
  );
};

export default OnboardingStartPageClient;
