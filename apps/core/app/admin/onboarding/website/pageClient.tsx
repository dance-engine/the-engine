"use client";

import { useState } from "react";
import type { FormEvent } from "react";
import Link from "next/link";
import { useAuth } from "@clerk/nextjs";
import useClerkSWR from "@dance-engine/utils/clerkSWR";
import { nameFromHypenated } from "@dance-engine/utils/textHelpers";

type WebsiteStep = {
  id: string;
  label: string;
  status: "pending" | "running" | "done" | "skipped" | "manual" | "failed";
};

export type WebsiteSetup = {
  organisation: string;
  status: "requested" | "running" | "complete" | "failed";
  error?: string | null;
  siteName?: string;
  editorEmail?: string;
  projectId?: string | null;
  existingProject?: boolean;
  steps: WebsiteStep[];
};

const POLL_INTERVAL_MS = 3000;

const STEP_MARKS: Record<WebsiteStep["status"], { mark: string; text: string; className: string }> = {
  pending: { mark: "○", text: "Waiting", className: "text-gray-400 dark:text-gray-500" },
  running: { mark: "…", text: "In progress", className: "text-blue-700 dark:text-blue-300" },
  done: { mark: "✓", text: "Done", className: "text-green-700 dark:text-green-300" },
  skipped: { mark: "–", text: "Skipped", className: "text-gray-500 dark:text-gray-400" },
  manual: { mark: "→", text: "To do by hand", className: "text-amber-700 dark:text-amber-300" },
  failed: { mark: "✕", text: "Failed", className: "text-red-700 dark:text-red-300" },
};

const isSetup = (value: unknown): value is WebsiteSetup =>
  !!value && typeof value === "object" && Array.isArray((value as WebsiteSetup).steps);

const inputClass =
  "mt-1 w-full rounded-md border border-gray-300 dark:border-slate-600 bg-white dark:bg-dark-background px-3 py-2 text-sm text-gray-900 dark:text-white";

const OnboardingWebsitePageClient = ({
  organisation,
  connected,
  primaryDomain,
}: {
  organisation: string;
  connected: boolean;
  primaryDomain: string | null;
}) => {
  const { getToken } = useAuth();
  const endpoint = `${process.env.NEXT_PUBLIC_DANCE_ENGINE_API}/organisations/${organisation}/website`;
  const { data, error, isLoading, mutate } = useClerkSWR(endpoint, {
    refreshInterval: (latest: unknown) =>
      isSetup(latest) && ["requested", "running"].includes(latest.status) ? POLL_INTERVAL_MS : 0,
  });
  // A 404 (not set up yet) comes back as its message, without any steps.
  const setup = isSetup(data) ? data : null;

  const [useExisting, setUseExisting] = useState<boolean | null>(null);
  const [projectId, setProjectId] = useState<string | null>(null);
  const [siteName, setSiteName] = useState<string | null>(null);
  const [editorEmail, setEditorEmail] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");

  const useExistingValue = useExisting ?? setup?.existingProject ?? false;
  const projectIdValue = projectId ?? (setup?.existingProject ? setup.projectId : null) ?? "";
  const siteNameValue = siteName ?? (setup?.siteName || null) ?? nameFromHypenated(organisation);
  const editorEmailValue = editorEmail ?? setup?.editorEmail ?? "";
  const canSubmit = !setup || setup.status === "failed";

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (isSubmitting) return;
    setErrorMessage("");
    setIsSubmitting(true);

    try {
      const response = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${await getToken()}` },
        body: JSON.stringify(
          useExistingValue
            ? { project_id: projectIdValue.trim(), ...(editorEmailValue.trim() && { editor_email: editorEmailValue }) }
            : { site_name: siteNameValue, editor_email: editorEmailValue },
        ),
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) {
        throw new Error(
          typeof payload?.message === "string" ? payload.message : `Failed to start the setup (${response.status})`,
        );
      }
      await mutate(payload, { revalidate: false });
    } catch (submitError) {
      setErrorMessage(submitError instanceof Error ? submitError.message : "Unable to start the setup");
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="w-full max-w-4xl py-2">
      <div className="pb-6">
        <p className="text-sm font-medium text-gray-500 dark:text-gray-400">
          Admin / <Link href="/admin/sites" className="hover:underline">Sites</Link>
        </p>
        <h1 className="mt-2 text-base font-semibold text-gray-900 dark:text-white">Set up website</h1>
        <p className="mt-2 text-sm text-gray-700 dark:text-dark-secondary">
          Create a Sanity project for <span className="font-mono">{organisation}</span>, or connect one it already has.
        </p>
      </div>

      {connected && !setup ? (
        <p className="text-sm text-gray-700 dark:text-dark-secondary">This organisation already has a website.</p>
      ) : isLoading ? (
        <p className="text-sm text-gray-700 dark:text-dark-secondary">Loading…</p>
      ) : error ? (
        <p className="text-sm text-red-700 dark:text-red-300">Could not load the website setup.</p>
      ) : (
        <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_20rem]">
          <section className="rounded-lg border border-gray-200 dark:border-slate-700 bg-white dark:bg-dark-background p-4 sm:p-6">
            {!primaryDomain && (
              <div className="mb-4 rounded-md border border-amber-100 dark:border-amber-500/30 bg-amber-50 dark:bg-amber-500/10 px-4 py-3 text-sm text-amber-700 dark:text-amber-300">
                This organisation has no domain yet. The website can be set up, but previews need a domain to open on.
              </div>
            )}
            {errorMessage && (
              <div className="mb-4 rounded-md border border-red-200 dark:border-red-500/30 bg-red-50 dark:bg-red-500/10 px-4 py-3 text-sm text-red-700 dark:text-red-300">
                {errorMessage}
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-4">
              <fieldset disabled={!canSubmit || isSubmitting} className="space-y-2 text-sm text-gray-900 dark:text-white">
                <legend className="font-medium">Sanity project</legend>
                <label className="flex items-center gap-2">
                  <input type="radio" name="project" checked={!useExistingValue} onChange={() => setUseExisting(false)} />
                  Create a new one
                </label>
                <label className="flex items-center gap-2">
                  <input type="radio" name="project" checked={useExistingValue} onChange={() => setUseExisting(true)} />
                  Connect an existing one
                </label>
              </fieldset>
              {useExistingValue ? (
                <label className="block text-sm font-medium text-gray-900 dark:text-white">
                  Project ID
                  <input
                    type="text"
                    required
                    pattern="\s*[a-z0-9]+\s*"
                    title="Lowercase letters and numbers, e.g. oilcafsh"
                    value={projectIdValue}
                    onChange={(event) => setProjectId(event.target.value)}
                    disabled={!canSubmit || isSubmitting}
                    className={`${inputClass} font-mono`}
                  />
                  <span className="mt-1 block text-xs font-normal text-gray-500 dark:text-gray-400">
                    From the project&apos;s page in Sanity. Its content and people are left as they are.
                  </span>
                </label>
              ) : (
                <label className="block text-sm font-medium text-gray-900 dark:text-white">
                  Site name
                  <input
                    type="text"
                    required
                    minLength={2}
                    maxLength={80}
                    value={siteNameValue}
                    onChange={(event) => setSiteName(event.target.value)}
                    disabled={!canSubmit || isSubmitting}
                    className={inputClass}
                  />
                </label>
              )}
              <label className="block text-sm font-medium text-gray-900 dark:text-white">
                Editor&apos;s email{useExistingValue && " (optional)"}
                <input
                  type="email"
                  required={!useExistingValue}
                  value={editorEmailValue}
                  onChange={(event) => setEditorEmail(event.target.value)}
                  disabled={!canSubmit || isSubmitting}
                  className={inputClass}
                />
                <span className="mt-1 block text-xs font-normal text-gray-500 dark:text-gray-400">
                  {useExistingValue ? "Only if someone new needs access. " : ""}You&apos;ll invite them in Sanity
                  yourself, once the project is ready.
                </span>
              </label>
              {canSubmit && (
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="rounded-md bg-keppel-on-light px-3 py-2 text-sm font-semibold text-white shadow-sm hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {isSubmitting ? "Starting…" : setup ? "Retry" : useExistingValue ? "Connect website" : "Set up website"}
                </button>
              )}
            </form>
          </section>

          <aside className="rounded-lg border border-gray-200 dark:border-slate-700 bg-white dark:bg-dark-background p-4 sm:p-6">
            <h2 className="text-sm font-semibold text-gray-900 dark:text-white">Progress</h2>
            {setup ? (
              <>
                <ul className="mt-3 space-y-2 text-sm" aria-live="polite">
                  {setup.steps.map((step) => {
                    const { mark, text, className } = STEP_MARKS[step.status];
                    return (
                      <li key={step.id} className={`flex gap-2 ${className}`} title={text}>
                        <span aria-hidden="true" className="w-4 text-center">{mark}</span>
                        <span>{step.label}<span className="sr-only">: {text}</span></span>
                      </li>
                    );
                  })}
                </ul>
                {setup.projectId && setup.steps.some((step) => step.status === "manual") && (
                  <div className="mt-4 rounded-md border border-amber-100 dark:border-amber-500/30 bg-amber-50 dark:bg-amber-500/10 px-3 py-2 text-sm text-amber-700 dark:text-amber-300">
                    Invite {setup.editorEmail ? <span className="break-all font-medium">{setup.editorEmail}</span> : "the editor"}
                    {!setup.existingProject && " and a Dance Engine admin"} as <span className="font-medium">Administrator</span>,
                    under Members in{" "}
                    <a
                      href={`https://www.sanity.io/manage/project/${setup.projectId}`}
                      target="_blank"
                      rel="noreferrer"
                      className="font-medium underline"
                    >
                      the Sanity project
                    </a>
                    .
                  </div>
                )}
                {setup.status === "complete" ? (
                  <p className="mt-4 text-sm text-green-800 dark:text-green-300">
                    {setup.steps.some((step) => step.id === "connect" && step.status === "skipped")
                      ? `Sanity is ready, but the website isn't connected: only the live setup does that. There, connect project ${setup.projectId}.`
                      : "Website set up. Switch to this organisation and open Content to start editing."}
                  </p>
                ) : setup.status === "failed" ? (
                  <p className="mt-4 text-sm text-red-700 dark:text-red-300">{setup.error || "The setup failed."}</p>
                ) : (
                  <p className="mt-4 text-sm text-gray-600 dark:text-dark-secondary">
                    This takes a few minutes. You can close this page: the setup carries on.
                  </p>
                )}
              </>
            ) : (
              <p className="mt-3 text-sm text-gray-600 dark:text-dark-secondary">
                Submit the form to start the setup and follow its progress here.
              </p>
            )}
          </aside>
        </div>
      )}
    </div>
  );
};

export default OnboardingWebsitePageClient;
