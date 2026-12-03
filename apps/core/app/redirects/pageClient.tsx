"use client";

import { FormEvent, useEffect, useState } from "react";
import { useOrgContext } from "@dance-engine/utils/OrgContext";
import useClerkSWR from "@dance-engine/utils/clerkSWR";
import type { OrgSoloSettings } from "@dance-engine/utils/solo-edge-config-write";

const isLocalDomain = (domain: string) =>
  domain === "localhost" ||
  domain.endsWith(".localhost") ||
  domain.endsWith(".local") ||
  domain.endsWith(".vercel.app") ||
  /^\d+(\.\d+){3}$/.test(domain);

/** Redirect sources can be host-specific URLs ("https://example.com/feedback") as well as paths. */
const isUrlSource = (source: string) => /^https?:\/\//i.test(source);

const stripHostWww = (host: string) => host.replace(/^www\./, "");

const normaliseSource = (value: string) => {
  const trimmed = value.trim();
  if (isUrlSource(trimmed)) {
    // Lower-cases the scheme and host; drops any query string, hash and trailing slash.
    try {
      const url = new URL(trimmed);
      return `${url.protocol}//${url.hostname}${url.pathname.replace(/\/+$/, "")}`;
    } catch {
      return trimmed;
    }
  }
  const withSlash = trimmed.startsWith("/") ? trimmed : `/${trimmed}`;
  return withSlash === "/" ? "/" : withSlash.replace(/\/+$/, "");
};

const sourcePath = (source: string) => {
  if (!isUrlSource(source)) return source;
  const match = source.match(/^https?:\/\/[^/]+(\/.*)?$/);
  return match?.[1] || "/";
};

// Small buttons for each redirect row, in the core app's usual keppel style.
// Remove is outlined in red instead, as it can't be undone.
const ROW_BUTTON_BASE =
  "rounded-md px-3 py-1.5 text-sm font-semibold disabled:cursor-not-allowed disabled:opacity-60";
const ROW_BUTTON = `${ROW_BUTTON_BASE} bg-keppel-on-light text-white shadow-sm hover:opacity-90`;
const ROW_DANGER_BUTTON = `${ROW_BUTTON_BASE} bg-white dark:bg-dark-background text-red-700 dark:text-red-300 ring-1 ring-inset ring-red-300 dark:ring-red-500/50 hover:bg-red-50 dark:hover:bg-red-500/10`;

const QR_SIZE = 512;

/** QR image URL from goqr.me (api.qrserver.com) for a public address. */
const qrImageUrl = (data: string) =>
  `https://api.qrserver.com/v1/create-qr-code/?size=${QR_SIZE}x${QR_SIZE}&format=png&margin=8&data=${encodeURIComponent(data)}`;

const validate = (source: string, target: string, domains: string[]): string | null => {
  if (isUrlSource(source)) {
    if (!/^https?:\/\/[a-z0-9-]+(\.[a-z0-9-]+)*(\/[a-zA-Z0-9_-]+)*$/.test(source)) {
      return "The link must look like https://www.yoursite.com/feedback — letters, numbers, - and _ only in the path.";
    }
    const host = stripHostWww(new URL(source).hostname);
    if (!domains.some((domain) => stripHostWww(domain.toLowerCase()) === host)) {
      return "That link isn't on one of your domains. Use one of your site's domains, or just the path.";
    }
  } else if (!/^\/([a-zA-Z0-9_-]+(\/[a-zA-Z0-9_-]+)*)?$/.test(source)) {
    return "The path must look like /feedback — letters, numbers, - and _ only.";
  }
  if (sourcePath(source) === "/events") return "/events always shows your events list and can't be redirected.";
  if (!/^\/(?!\/)\S*$/.test(target) && !/^https:\/\/\S+$/.test(target)) {
    return "Send visitors to a page on your site (/events/…) or a full https:// link.";
  }
  if (source === target) return "A redirect can't point to itself.";
  return null;
};

const RedirectsPageClient = () => {
  const { activeOrg } = useOrgContext();
  const endpoint = activeOrg ? `/api/solo-config/${activeOrg}` : null;
  const { data, error, isLoading, mutate } = useClerkSWR(endpoint);
  const settings = data as OrgSoloSettings | undefined;

  const [source, setSource] = useState("");
  /** "" = all domains (plain path key); otherwise the host the redirect is limited to. */
  const [sourceDomain, setSourceDomain] = useState("");
  const [target, setTarget] = useState("");
  const [formError, setFormError] = useState<string | null>(null);
  const [savingKey, setSavingKey] = useState<string | null>(null);
  const [qrPath, setQrPath] = useState<string | null>(null);

  useEffect(() => {
    if (!qrPath) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setQrPath(null);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [qrPath]);

  const redirects = settings?.redirects ?? {};
  // Switched-off redirects: kept so they can be switched back on, but not applied.
  const disabledRedirects = settings?.disabledRedirects ?? {};
  const siteDomain = settings?.domains.find((domain) => !isLocalDomain(domain)) ?? null;
  // The site matches www and non-www alike, so offer each domain once without the www.
  const domainOptions = [
    ...new Set(
      (settings?.domains ?? [])
        .filter((domain) => !isLocalDomain(domain))
        .map((domain) => stripHostWww(domain.toLowerCase())),
    ),
  ];

  /** Saves the active redirects, and the switched-off ones when given (otherwise those are kept). */
  const saveRedirects = async (next: Record<string, string>, key: string, nextDisabled?: Record<string, string>) => {
    if (!endpoint) return false;
    setSavingKey(key);
    setFormError(null);
    try {
      const res = await fetch(endpoint, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ area: "redirects", value: next, disabled: nextDisabled }),
      });
      const result = await res.json();
      if (!res.ok) {
        setFormError(result.error ?? "Could not save redirects.");
        return false;
      }
      await mutate(result, { revalidate: false });
      return true;
    } catch {
      setFormError("Could not save redirects. Check your connection and try again.");
      return false;
    } finally {
      setSavingKey(null);
    }
  };

  const handleAdd = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const rawSource =
      sourceDomain && !isUrlSource(source)
        ? `https://${sourceDomain}/${source.trim().replace(/^\/+/, "")}`
        : source;
    const nextSource = normaliseSource(rawSource);
    const nextTarget = target.trim();

    const problem = validate(nextSource, nextTarget, settings?.domains ?? []);
    if (problem) {
      setFormError(problem);
      return;
    }
    if (redirects[nextSource]) {
      setFormError(`${nextSource} already redirects. Remove it first to change it.`);
      return;
    }
    if (disabledRedirects[nextSource]) {
      setFormError(`${nextSource} already has a redirect that's switched off. Enable it, or remove it first to change it.`);
      return;
    }

    if (await saveRedirects({ ...redirects, [nextSource]: nextTarget }, "add")) {
      setSource("");
      setSourceDomain("");
      setTarget("");
    }
  };

  const handleRemove = (path: string) => {
    const { [path]: _removed, ...rest } = redirects;
    const { [path]: _removedDisabled, ...restDisabled } = disabledRedirects;
    void saveRedirects(rest, `remove:${path}`, restDisabled);
  };

  /** Switches a redirect off (kept, not applied) or back on. */
  const handleToggle = (path: string) => {
    const { [path]: activeTarget, ...restActive } = redirects;
    const { [path]: disabledTarget, ...restDisabled } = disabledRedirects;
    if (activeTarget !== undefined) {
      void saveRedirects(restActive, `toggle:${path}`, { ...restDisabled, [path]: activeTarget });
    } else if (disabledTarget !== undefined) {
      void saveRedirects({ ...restActive, [path]: disabledTarget }, `toggle:${path}`, restDisabled);
    }
  };

  if (!activeOrg) return <p className="w-full text-sm text-gray-700 dark:text-dark-secondary">Select an organisation to manage redirects.</p>;
  if (error) return <p className="w-full text-sm text-red-700 dark:text-red-300">Could not load redirects.</p>;
  if (isLoading || !settings) return <p className="w-full text-sm text-gray-700 dark:text-dark-secondary">Loading...</p>;

  const entries = [
    ...Object.entries(redirects).map(([path, destination]) => ({ path, destination, enabled: true })),
    ...Object.entries(disabledRedirects).map(([path, destination]) => ({ path, destination, enabled: false })),
  ].sort((a, b) => a.path.localeCompare(b.path));

  return (
    <div className="w-full">
      <div className="w-full pb-6">
        <h1 className="text-base font-semibold text-gray-900 dark:text-white">Redirects</h1>
        <p className="mt-2 text-sm text-gray-700 dark:text-dark-secondary">
          Send visitors from a short path on your website to another page or link. Changes go live
          within a few seconds.
        </p>
      </div>

      <div className="space-y-6">
        <section className="rounded-lg border border-gray-200 dark:border-slate-700 bg-white dark:bg-dark-background p-4 sm:p-6">
          <h2 className="text-sm font-semibold text-gray-900 dark:text-white">Add a redirect</h2>
          <form
            onSubmit={handleAdd}
            className="mt-4 grid gap-4 md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto] md:items-start"
          >
            <div className="space-y-2">
              <label htmlFor="redirect-source" className="block text-sm font-semibold text-gray-900 dark:text-white">
                From
              </label>
              <div className="flex rounded-md border border-gray-300 dark:border-slate-600">
                {!isUrlSource(source) && (
                  <span className="flex max-w-[60%] shrink-0 items-center rounded-l-md border-r border-gray-300 dark:border-slate-600 bg-gray-50 dark:bg-white/5 pr-3 font-mono text-sm text-gray-500 dark:text-gray-400">
                    <select
                      aria-label="Domain"
                      value={sourceDomain}
                      onChange={(event) => setSourceDomain(event.target.value)}
                      className="min-w-0 truncate rounded-l-md border-0 bg-transparent py-2 pl-3 pr-7 font-mono text-sm text-gray-700 dark:text-dark-secondary focus:ring-0"
                    >
                      <option value="">All domains</option>
                      {domainOptions.map((domain) => (
                        <option key={domain} value={domain}>{domain}</option>
                      ))}
                    </select>
                    /
                  </span>
                )}
                <input
                  id="redirect-source"
                  value={source}
                  onChange={(event) => setSource(event.target.value.replace(/^\/+/, ""))}
                  placeholder="feedback"
                  className={`min-w-0 flex-1 px-3 py-2 font-mono text-sm ${isUrlSource(source) ? "rounded-md" : "rounded-r-md"}`}
                />
              </div>
              <p className="text-sm text-gray-600 dark:text-dark-secondary">
                Leave blank to redirect your homepage. Choose a domain to redirect only on that
                domain (with or without www).
              </p>
            </div>

            <div className="space-y-2">
              <label htmlFor="redirect-target" className="block text-sm font-semibold text-gray-900 dark:text-white">
                To
              </label>
              <input
                id="redirect-target"
                value={target}
                onChange={(event) => setTarget(event.target.value)}
                placeholder="https://"
                required
                className="w-full rounded-md border border-gray-300 dark:border-slate-600 px-3 py-2 font-mono text-sm"
              />
              <p className="text-sm text-gray-600 dark:text-dark-secondary">A page on your site (/events/…) or a full https:// link.</p>
            </div>

            <div className="md:pt-7">
              <button
                type="submit"
                disabled={savingKey !== null}
                className="w-full whitespace-nowrap rounded-md bg-cerise-on-light px-4 py-2 text-sm font-semibold text-white disabled:cursor-not-allowed disabled:opacity-60 md:w-auto"
              >
                {savingKey === "add" ? "Saving..." : "Add redirect"}
              </button>
            </div>

            {formError && (
              <p className="text-sm text-red-700 dark:text-red-300 md:col-span-3" role="alert">{formError}</p>
            )}
          </form>
        </section>

        <section className="overflow-hidden rounded-lg border border-gray-200 dark:border-slate-700 bg-white dark:bg-dark-background">
          {entries.length === 0 ? (
            <p className="p-6 text-sm text-gray-600 dark:text-dark-secondary">No redirects yet.</p>
          ) : (
            <table className="w-full table-fixed text-left text-sm">
              <thead className="border-b border-gray-200 dark:border-slate-700 bg-gray-50 dark:bg-white/5 text-gray-900 dark:text-white">
                <tr>
                  <th className="w-2/5 px-4 py-3 font-semibold">From</th>
                  <th className="px-4 py-3 font-semibold">To</th>
                  <th className="w-80 px-4 py-3"><span className="sr-only">Actions</span></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-200 dark:divide-slate-700">
                {entries.map(({ path, destination, enabled }) => (
                  <tr key={path} className={enabled ? undefined : "bg-gray-50 dark:bg-white/5"}>
                    <td className={`truncate px-4 py-3 font-mono ${enabled ? "text-gray-900 dark:text-white" : "text-gray-500 dark:text-gray-400"}`} title={path}>
                      {!enabled && (
                        <span className="mr-2 rounded-full bg-gray-200 dark:bg-white/15 px-2 py-0.5 font-sans text-xs font-semibold text-gray-700 dark:text-dark-secondary">
                          Off
                        </span>
                      )}
                      {!isUrlSource(path) && <span className="mr-2 font-sans text-gray-500 dark:text-gray-400">All domains</span>}
                      {path}
                    </td>
                    <td className={`truncate px-4 py-3 font-mono ${enabled ? "text-gray-700 dark:text-dark-secondary" : "text-gray-500 dark:text-gray-400"}`} title={destination}>
                      {destination}
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex justify-end gap-2 whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => setQrPath(path)}
                        disabled={!siteDomain && !isUrlSource(path)}
                        title={siteDomain || isUrlSource(path) ? undefined : "Add a live domain to generate QR codes"}
                        className={ROW_BUTTON}
                      >
                        QR code
                      </button>
                      <button
                        type="button"
                        onClick={() => handleToggle(path)}
                        disabled={savingKey !== null}
                        title={enabled ? "Stop redirecting, but keep it to switch back on later" : undefined}
                        className={ROW_BUTTON}
                      >
                        {savingKey === `toggle:${path}`
                          ? enabled ? "Disabling..." : "Enabling..."
                          : enabled ? "Disable" : "Enable"}
                      </button>
                      <button
                        type="button"
                        onClick={() => handleRemove(path)}
                        disabled={savingKey !== null}
                        className={ROW_DANGER_BUTTON}
                      >
                        {savingKey === `remove:${path}` ? "Removing..." : "Remove"}
                      </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </section>
      </div>

      {qrPath && (isUrlSource(qrPath) || siteDomain) && (
        <QrCodeDialog
          url={isUrlSource(qrPath) ? qrPath : `https://${siteDomain}${qrPath}`}
          onClose={() => setQrPath(null)}
        />
      )}
    </div>
  );
};

const QrCodeDialog = ({ url, onClose }: { url: string; onClose: () => void }) => {
  const imageUrl = qrImageUrl(url);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="qr-dialog-title"
        className="max-h-full w-full max-w-[34rem] overflow-y-auto rounded-lg bg-white dark:bg-dark-background p-4 shadow-xl sm:p-6"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4">
          <div className="min-w-0">
            <h2 id="qr-dialog-title" className="text-sm font-semibold text-gray-900 dark:text-white">QR code</h2>
            <p className="mt-1 truncate font-mono text-sm text-gray-600 dark:text-dark-secondary" title={url}>{url}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-sm font-semibold text-cerise-on-light hover:underline"
          >
            Close
          </button>
        </div>

        {/* eslint-disable-next-line @next/next/no-img-element -- external generated image */}
        <img
          src={imageUrl}
          alt={`QR code for ${url}`}
          width={QR_SIZE}
          height={QR_SIZE}
          className="mx-auto mt-4 aspect-square w-full max-w-[512px] border border-gray-200 dark:border-slate-700"
        />

        <a
          href={imageUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="mt-4 inline-block text-sm font-semibold text-cerise-on-light hover:underline"
        >
          Open image in new tab
        </a>
      </div>
    </div>
  );
};

export default RedirectsPageClient;
