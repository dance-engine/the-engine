"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import useSWR from "swr";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useOrgContext } from "@dance-engine/utils/OrgContext";
import useClerkSWR from "@dance-engine/utils/clerkSWR";
import { nameFromHypenated } from "@dance-engine/utils/textHelpers";
import type { SitesConfigResponse } from "../../api/super-admin/sites/route";
import type { SiteCheckResult } from "../../api/super-admin/sites/check/route";
import type { WebsiteSetup } from "../onboarding/website/pageClient";

type CoreOrganisation = { organisation?: string; name?: string; status?: string };

type SiteRow = {
  slug: string;
  name: string;
  status: string | null;
  inCore: boolean;
  domains: string[];
  theme: string | null;
};

type CheckState = SiteCheckResult | "checking" | undefined;

const ORGS_API_URL = `${process.env.NEXT_PUBLIC_DANCE_ENGINE_API}/organisations`;
const WEBSITES_API_URL = `${ORGS_API_URL}/websites`;
const CHECK_CONCURRENCY = 4;
const SLOW_MS = 3000;

const fetchJson = async (url: string) => {
  const response = await fetch(url, { cache: "no-store" });
  if (!response.ok) throw new Error(`Bad status: ${response.status}`);
  return response.json();
};

/** Domains that only exist on a dev machine or a preview deployment, so aren't worth checking. */
const isLocalDomain = (domain: string) =>
  domain === "localhost" ||
  domain.endsWith(".localhost") ||
  domain.endsWith(".local") ||
  /^\d+(\.\d+){3}$/.test(domain);

const STATUS_ORDER: Record<string, number> = { active: 0, setup: 1, draft: 2, suspended: 3, archived: 4 };

const statusBadgeClass = (status: string | null) => {
  switch (status) {
    case "active":
      return "bg-green-50 dark:bg-green-500/10 text-green-700 dark:text-green-300 ring-green-600/20 dark:ring-green-400/30";
    case "setup":
    case "draft":
      return "bg-yellow-50 dark:bg-yellow-500/10 text-yellow-800 dark:text-yellow-300 ring-yellow-600/20 dark:ring-yellow-400/30";
    case "suspended":
    case "archived":
      return "bg-gray-100 dark:bg-white/10 text-gray-600 dark:text-dark-secondary ring-gray-500/20 dark:ring-gray-400/20";
    default:
      return "bg-red-50 dark:bg-red-500/10 text-red-700 dark:text-red-300 ring-red-600/20 dark:ring-red-400/30";
  }
};

const CheckBadge = ({ check }: { check: CheckState }) => {
  if (check === undefined) return <span className="text-gray-400 dark:text-gray-500">—</span>;
  if (check === "checking") return <span className="text-gray-500 dark:text-gray-400">Checking…</span>;

  const slow = check.ok && (check.ms ?? 0) > SLOW_MS;
  const label = check.error ?? `${check.status}${check.ms !== null ? ` · ${check.ms}ms` : ""}`;
  const colour = !check.ok
    ? "bg-red-50 dark:bg-red-500/10 text-red-700 dark:text-red-300 ring-red-600/20 dark:ring-red-400/30"
    : slow
      ? "bg-yellow-50 dark:bg-yellow-500/10 text-yellow-800 dark:text-yellow-300 ring-yellow-600/20 dark:ring-yellow-400/30"
      : "bg-green-50 dark:bg-green-500/10 text-green-700 dark:text-green-300 ring-green-600/20 dark:ring-green-400/30";

  return (
    <span
      className={`inline-flex items-center rounded-md px-2 py-0.5 text-xs font-medium ring-1 ring-inset ${colour}`}
      title={check.finalUrl ? `Redirected to ${check.finalUrl}` : undefined}
    >
      {label}
      {check.finalUrl && " ↪"}
    </span>
  );
};

const WebsiteCell = ({ row, connected, setup }: { row: SiteRow; connected: boolean; setup?: WebsiteSetup }) => {
  const href = `/admin/onboarding/website?org=${encodeURIComponent(row.slug)}`;
  const linkClass = "text-keppel-on-light hover:underline";

  if (setup?.status === "failed") return <Link href={href} className="text-red-700 dark:text-red-300 hover:underline">Needs attention</Link>;
  if (setup && setup.status !== "complete") return <Link href={href} className={linkClass}>Setting up…</Link>;
  if (connected || setup) return <span className="text-gray-700 dark:text-dark-secondary">Ready</span>;
  if (!row.inCore || ["archived", "suspended"].includes(row.status ?? "")) return <span className="text-gray-400 dark:text-gray-500">—</span>;
  return <Link href={href} className={linkClass}>Set up</Link>;
};

const SitesPageClient = () => {
  const router = useRouter();
  const { activeOrg, switchOrg } = useOrgContext();
  const { data: orgData, error: orgError, isLoading: orgsLoading } = useClerkSWR(ORGS_API_URL, {
    revalidateOnFocus: false,
  });
  const { data: config, error: configError, isLoading: configLoading } = useSWR<SitesConfigResponse>(
    "/api/super-admin/sites",
    fetchJson,
    { revalidateOnFocus: false },
  );

  // Extra detail only, so the page still works without it.
  const { data: websiteData } = useClerkSWR(WEBSITES_API_URL, { revalidateOnFocus: false });
  const websiteSetups = useMemo(
    () => new Map(((websiteData?.websites ?? []) as WebsiteSetup[]).map((setup) => [setup.organisation, setup])),
    [websiteData],
  );

  const [checks, setChecks] = useState<Record<string, CheckState>>({});
  const [query, setQuery] = useState("");
  const [hideInactive, setHideInactive] = useState(true);
  const [switchingTo, setSwitchingTo] = useState<string | null>(null);
  const autoChecked = useRef(false);

  const rows = useMemo<SiteRow[]>(() => {
    const coreOrgs: CoreOrganisation[] = orgData?.organisations ?? [];
    const domains = config?.domains ?? {};
    const themes = config?.themes ?? {};
    const bySlug = new Map<string, SiteRow>();

    coreOrgs.forEach((org) => {
      if (!org.organisation) return;
      bySlug.set(org.organisation, {
        slug: org.organisation,
        name: org.name || nameFromHypenated(org.organisation),
        status: org.status ?? null,
        inCore: true,
        domains: domains[org.organisation] ?? [],
        theme: themes[org.organisation] ?? null,
      });
    });

    // Orgs with domains in Edge Config but no record in the core, e.g. left behind after a delete.
    Object.entries(domains).forEach(([slug, orgDomains]) => {
      if (bySlug.has(slug)) return;
      bySlug.set(slug, {
        slug,
        name: nameFromHypenated(slug),
        status: null,
        inCore: false,
        domains: orgDomains,
        theme: themes[slug] ?? null,
      });
    });

    return [...bySlug.values()].sort(
      (a, b) =>
        (STATUS_ORDER[a.status ?? ""] ?? 5) - (STATUS_ORDER[b.status ?? ""] ?? 5) ||
        a.name.localeCompare(b.name) ||
        a.slug.localeCompare(b.slug),
    );
  }, [orgData, config]);

  const visibleRows = useMemo(() => {
    const q = query.trim().toLowerCase();
    return rows.filter(
      (row) =>
        (!hideInactive || !["archived", "suspended"].includes(row.status ?? "")) &&
        (!q ||
          row.name.toLowerCase().includes(q) ||
          row.slug.includes(q) ||
          row.domains.some((domain) => domain.includes(q))),
    );
  }, [rows, query, hideInactive]);

  const checkDomains = useCallback(async (domains: string[]) => {
    setChecks((prev) => {
      const next = { ...prev };
      domains.forEach((domain) => (next[domain] = "checking"));
      return next;
    });

    const queue = [...domains];
    const worker = async () => {
      for (let domain = queue.shift(); domain; domain = queue.shift()) {
        let result: SiteCheckResult;
        try {
          result = await fetchJson(`/api/super-admin/sites/check?domain=${encodeURIComponent(domain)}`);
        } catch (error) {
          result = {
            domain,
            ok: false,
            status: null,
            ms: null,
            finalUrl: null,
            error: `Check failed: ${(error as Error).message}`,
          };
        }
        setChecks((prev) => ({ ...prev, [domain]: result }));
      }
    };
    await Promise.all(Array.from({ length: CHECK_CONCURRENCY }, worker));
  }, []);

  const checkableDomains = useCallback(
    (list: SiteRow[]) => [...new Set(list.flatMap((row) => row.domains).filter((d) => !isLocalDomain(d)))],
    [],
  );

  // Check every live site once, as soon as both lists have loaded.
  useEffect(() => {
    if (autoChecked.current || !orgData || !config) return;
    autoChecked.current = true;
    checkDomains(checkableDomains(rows.filter((row) => row.status === "active" || !row.inCore)));
  }, [orgData, config, rows, checkDomains, checkableDomains]);

  const handleSwitch = async (slug: string) => {
    setSwitchingTo(slug);
    try {
      await switchOrg(slug);
      router.push("/");
      router.refresh();
    } finally {
      setSwitchingTo(null);
    }
  };

  const summary = useMemo(() => {
    const results = Object.values(checks).filter((c): c is SiteCheckResult => !!c && c !== "checking");
    return {
      checking: Object.values(checks).filter((c) => c === "checking").length,
      down: results.filter((c) => !c.ok).length,
      up: results.filter((c) => c.ok).length,
    };
  }, [checks]);

  if (orgError || configError) {
    return (
      <p className="w-full text-sm text-red-700 dark:text-red-300">
        Could not load {orgError ? "organisations from the core" : "site settings from Edge Config"}.
      </p>
    );
  }
  if (orgsLoading || configLoading) return <p className="w-full text-sm text-gray-700 dark:text-dark-secondary">Loading...</p>;

  const isChecking = summary.checking > 0;

  return (
    <div className="w-full max-w-6xl space-y-6 py-6">
      <div className="sm:flex sm:items-end sm:justify-between sm:gap-4">
        <div>
          <h1 className="text-base font-semibold text-gray-900 dark:text-white">Sites</h1>
          <p className="mt-2 text-sm text-gray-700 dark:text-dark-secondary">
            Every organisation in the core, with its website domains. Active sites are checked when the page
            opens.
          </p>
          <p className="mt-1 text-sm text-gray-700 dark:text-dark-secondary">
            {rows.length} organisations · {summary.up} up · {summary.down} down
            {isChecking && ` · checking ${summary.checking}…`}
          </p>
        </div>
        <button
          type="button"
          onClick={() => checkDomains(checkableDomains(visibleRows))}
          disabled={isChecking}
          className="mt-4 rounded-md bg-keppel-on-light px-3 py-2 text-sm font-semibold text-white shadow-sm hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-60 sm:mt-0"
        >
          {isChecking ? "Checking…" : "Check all shown"}
        </button>
      </div>

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
        <input
          type="search"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Find by name, slug or domain…"
          aria-label="Find organisation"
          className="w-full rounded-md border border-gray-300 dark:border-slate-600 px-3 py-2 text-sm sm:max-w-xs"
        />
        <label className="flex items-center gap-2 text-sm text-gray-700 dark:text-dark-secondary">
          <input
            type="checkbox"
            checked={hideInactive}
            onChange={(event) => setHideInactive(event.target.checked)}
            className="rounded border-gray-300 dark:border-slate-600"
          />
          Hide archived and suspended
        </label>
      </div>

      <section className="overflow-x-auto rounded-lg border border-gray-200 dark:border-slate-700 bg-white dark:bg-dark-background">
        {visibleRows.length === 0 ? (
          <p className="p-6 text-sm text-gray-600 dark:text-dark-secondary">No organisations match.</p>
        ) : (
          <table className="w-full text-left text-sm">
            <thead className="border-b border-gray-200 dark:border-slate-700 bg-gray-50 dark:bg-white/5 text-gray-900 dark:text-white">
              <tr>
                <th className="px-4 py-3 font-semibold">Organisation</th>
                <th className="px-4 py-3 font-semibold">Status</th>
                <th className="px-4 py-3 font-semibold">Domains</th>
                <th className="px-4 py-3 font-semibold">Theme</th>
                <th className="px-4 py-3 font-semibold">Website</th>
                <th className="px-4 py-3">
                  <span className="sr-only">Actions</span>
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-200 dark:divide-slate-700">
              {visibleRows.map((row) => {
                const rowDomains = row.domains.filter((d) => !isLocalDomain(d));
                return (
                  <tr key={row.slug} className="align-top">
                    <td className="px-4 py-3">
                      <div className="font-medium text-gray-900 dark:text-white">{row.name}</div>
                      <div className="font-mono text-xs text-gray-500 dark:text-gray-400">{row.slug}</div>
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={`inline-flex items-center rounded-md px-2 py-0.5 text-xs font-medium ring-1 ring-inset ${statusBadgeClass(row.status)}`}
                      >
                        {row.inCore ? row.status ?? "unknown" : "not in core"}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      {row.domains.length === 0 ? (
                        <span className="text-gray-500 dark:text-gray-400">No domains</span>
                      ) : (
                        <ul className="space-y-1">
                          {row.domains.map((domain) => (
                            <li key={domain} className="flex flex-wrap items-center gap-2">
                              {isLocalDomain(domain) ? (
                                <span className="font-mono text-gray-500 dark:text-gray-400">{domain}</span>
                              ) : (
                                <>
                                  <a
                                    href={`https://${domain}/`}
                                    target="_blank"
                                    rel="noreferrer"
                                    className="font-mono text-keppel-on-light hover:underline"
                                  >
                                    {domain}
                                  </a>
                                  <CheckBadge check={checks[domain]} />
                                </>
                              )}
                            </li>
                          ))}
                        </ul>
                      )}
                    </td>
                    <td className="px-4 py-3 font-mono text-xs text-gray-700 dark:text-dark-secondary">{row.theme ?? "default"}</td>
                    <td className="whitespace-nowrap px-4 py-3">
                      <WebsiteCell
                        row={row}
                        connected={config?.websites.includes(row.slug) ?? false}
                        setup={websiteSetups.get(row.slug)}
                      />
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex justify-end gap-2 whitespace-nowrap">
                        {rowDomains.length > 0 && (
                          <button
                            type="button"
                            onClick={() => checkDomains(rowDomains)}
                            disabled={rowDomains.some((d) => checks[d] === "checking")}
                            className="rounded-md bg-white dark:bg-dark-background px-3 py-1.5 text-sm font-semibold text-gray-900 dark:text-white ring-1 ring-inset ring-gray-300 dark:ring-slate-600 hover:bg-gray-50 dark:hover:bg-white/5 disabled:cursor-not-allowed disabled:opacity-60"
                          >
                            Check
                          </button>
                        )}
                        {row.inCore && row.slug !== activeOrg && (
                          <button
                            type="button"
                            onClick={() => handleSwitch(row.slug)}
                            disabled={switchingTo !== null}
                            className="rounded-md bg-keppel-on-light px-3 py-1.5 text-sm font-semibold text-white shadow-sm hover:opacity-90 disabled:cursor-wait disabled:opacity-60"
                          >
                            {switchingTo === row.slug ? "Switching…" : "Switch to"}
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </section>
    </div>
  );
};

export default SitesPageClient;
