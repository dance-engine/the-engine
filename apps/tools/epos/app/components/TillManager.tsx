"use client";

import { useCallback, useEffect, useState } from "react";
import { errorMessage, useEposApi } from "../lib/eposApi";
import type { Reader, ReadersResponse } from "../types/epos";
import DataLoading from "./DataLoading";

type TillManagerProps = {
  org: string;
  orgLabel: string;
  /** The event open on this device, if any: its logo and theme go on the till screen, else the organisation's. */
  event?: { ksuid: string; name: string };
  selectedReader: Reader | null;
  onSelect: (reader: Reader | null) => void;
  onClose: () => void;
};

const NEW_LOCATION = "__new__";

// The time makes each request a new URL, so a copy cached before the screen stopped being cacheable isn't reused.
const tillScreenUrl = (org: string, eventKsuid?: string) =>
  `/api/till-screen?org=${encodeURIComponent(org)}${eventKsuid ? `&event=${encodeURIComponent(eventKsuid)}` : ""}&t=${Date.now()}`;

/**
 * The branded idle screen for the till, as base64 PNG, or undefined if it can't be made.
 * Pairing goes ahead without it.
 */
async function loadTillScreen(org: string, eventKsuid?: string): Promise<string | undefined> {
  try {
    const response = await fetch(tillScreenUrl(org, eventKsuid), { cache: "no-store" });
    if (!response.ok) return undefined;
    const bytes = new Uint8Array(await response.arrayBuffer());
    let binary = "";
    for (let i = 0; i < bytes.length; i += 0x8000) {
      binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
    }
    return btoa(binary);
  } catch {
    return undefined;
  }
}

const screenNotice = (screen: string | null, brandName: string) => {
  if (screen === "applied") return `Till paired. Its screen will show ${brandName}'s branding within 10 minutes.`;
  if (screen === "kept") return "Till paired. It keeps the screen already set up in Stripe for this venue.";
  if (screen === "failed") return "Till paired, but its branded screen couldn't be set. Payments still work.";
  return "Till paired.";
};

const inputClass =
  "w-full rounded-lg border border-dark-outline bg-uberdark-background px-3 py-2 text-base text-primary-text-highlight placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-cerise-logo";
const buttonClass =
  "rounded-lg px-4 py-2 text-sm font-semibold transition disabled:cursor-not-allowed disabled:opacity-50";

function StatusDot({ reader }: { reader: Reader }) {
  const online = reader.status === "online";
  return (
    <span className="inline-flex items-center gap-1.5 text-xs text-slate-300">
      <span className={`h-2 w-2 rounded-full ${online ? "bg-keppel-logo" : "bg-slate-500"}`} />
      {reader.busy ? "Busy" : online ? "Online" : "Offline"}
    </span>
  );
}

/**
 * Tills are Stripe Terminal readers. A till belongs to one organisation's Stripe account at a time:
 * pair it here with the code it shows, and release it when it moves to another organisation.
 */
export default function TillManager({ org, orgLabel, event, selectedReader, onSelect, onClose }: TillManagerProps) {
  const selectedReaderId = selectedReader?.id ?? null;
  const eventKsuid = event?.ksuid;
  const brandName = event?.name ?? orgLabel;
  const api = useEposApi(org);
  const [data, setData] = useState<ReadersResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [busyId, setBusyId] = useState<string | null>(null);
  const [pairing, setPairing] = useState(false);
  const [branding, setBranding] = useState(false);
  const [notice, setNotice] = useState("");

  const [code, setCode] = useState("");
  const [label, setLabel] = useState("");
  const [locationId, setLocationId] = useState("");
  const [venue, setVenue] = useState({ display_name: "", line1: "", city: "", postal_code: "" });

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const response = await api<ReadersResponse>("/readers");
      setData(response);
      setLocationId((current) => current || response.locations[0]?.id || NEW_LOCATION);
    } catch (e) {
      setError(errorMessage(e, "Couldn't load tills."));
    } finally {
      setLoading(false);
    }
  }, [api]);

  useEffect(() => {
    void load();
  }, [load]);

  const release = async (reader: Reader) => {
    const name = reader.label || reader.serial_number || reader.id;
    if (!window.confirm(`Release ${name} from ${orgLabel}? It will need a new pairing code before it can be used again.`)) {
      return;
    }
    setBusyId(reader.id);
    setError("");
    try {
      await api(`/readers/${reader.id}`, { method: "DELETE" });
      if (reader.id === selectedReaderId) onSelect(null);
      await load();
    } catch (e) {
      setError(errorMessage(e, "Couldn't release the till."));
    } finally {
      setBusyId(null);
    }
  };

  const pair = async () => {
    setPairing(true);
    setError("");
    setNotice("");
    try {
      const newVenue = locationId === NEW_LOCATION;
      const splashscreen = await loadTillScreen(org, eventKsuid);
      const { reader, screen } = await api<{ reader: Reader; screen: string | null }>("/readers", {
        method: "POST",
        body: {
          registration_code: code.trim(),
          label: label.trim() || undefined,
          ...(newVenue ? { location: { ...venue, country: "GB" } } : { location_id: locationId }),
          splashscreen,
        },
      });
      setNotice(screenNotice(screen, brandName));
      setCode("");
      setLabel("");
      onSelect(reader);
      await load();
    } catch (e) {
      setError(errorMessage(e, "Couldn't pair the till."));
    } finally {
      setPairing(false);
    }
  };

  // Puts the current event's (or the organisation's) branding on the chosen till's venue.
  const setTillBranding = async () => {
    if (!selectedReaderId) return;
    setBranding(true);
    setError("");
    setNotice("");
    try {
      const splashscreen = await loadTillScreen(org, eventKsuid);
      if (!splashscreen) throw new Error("Couldn't make the till screen. Try again.");
      await api(`/readers/${selectedReaderId}/screen`, { method: "POST", body: { splashscreen } });
      setNotice(`Till screen set to ${brandName}'s branding. It can take up to 10 minutes to show.`);
    } catch (e) {
      setError(errorMessage(e, "Couldn't set the till screen."));
    } finally {
      setBranding(false);
    }
  };
  const selectedVenue = data?.locations.find((location) => location.id === selectedReader?.location)?.display_name;

  const newVenue = locationId === NEW_LOCATION;
  const canPair =
    code.trim().length > 0 &&
    (!newVenue || (venue.display_name.trim() && venue.line1.trim() && venue.city.trim() && venue.postal_code.trim()));

  return (
    <div className="fixed inset-0 z-30 flex items-end justify-center bg-black/60 sm:items-center" role="dialog" aria-modal="true">
      <div className="max-h-[92vh] w-full max-w-xl overflow-y-auto rounded-t-2xl bg-dark-background p-5 text-primary-text shadow-2xl sm:rounded-2xl">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 className="text-xl font-semibold text-primary-text-highlight">Tills</h2>
            <p className="text-sm text-slate-300">Card readers paired to {orgLabel}</p>
          </div>
          <button type="button" onClick={onClose} className={`${buttonClass} bg-white/10 hover:bg-white/20`}>
            Done
          </button>
        </div>

        {data?.shared_test_account ? (
          <p className="mt-4 rounded-lg border border-amber-300/40 bg-amber-300/10 px-3 py-2 text-xs text-amber-200">
            Preview: every organisation uses the demo Stripe test account, so these tills are shared between organisations
            and no real money moves.
          </p>
        ) : null}
        {error ? <p className="mt-4 rounded-lg border border-red-300 bg-red-50 px-3 py-2 text-sm text-red-800">{error}</p> : null}
        {notice ? <p className="mt-4 rounded-lg border border-keppel-logo/40 bg-keppel-logo/10 px-3 py-2 text-sm text-primary-text">{notice}</p> : null}

        <div className="mt-5 space-y-2">
          {loading && !data ? <DataLoading message="Loading tills..." tone="light" /> : null}
          {data && data.readers.length === 0 ? (
            <p className="rounded-lg bg-uberdark-background px-4 py-3 text-sm text-slate-300">
              No tills are paired to {orgLabel} yet. Pair one below.
            </p>
          ) : null}
          {data?.readers.map((reader) => {
            const selected = reader.id === selectedReaderId;
            return (
              <div
                key={reader.id}
                className={`flex items-center justify-between gap-3 rounded-xl border px-4 py-3 ${selected ? "border-cerise-logo bg-cerise-logo/10" : "border-dark-outline bg-uberdark-background"}`}
              >
                <div className="min-w-0">
                  <p className="truncate font-semibold text-primary-text-highlight">
                    {reader.label || reader.serial_number || reader.id}
                    {reader.simulated ? <span className="ml-2 rounded bg-amber-300 px-1.5 py-0.5 text-[10px] font-bold uppercase text-amber-900">Test</span> : null}
                  </p>
                  <div className="flex items-center gap-3">
                    <StatusDot reader={reader} />
                    {reader.serial_number ? <span className="text-xs text-slate-400">{reader.serial_number}</span> : null}
                  </div>
                </div>
                <div className="flex shrink-0 gap-2">
                  <button
                    type="button"
                    onClick={() => onSelect(selected ? null : reader)}
                    className={`${buttonClass} ${selected ? "bg-cerise-on-light text-white" : "bg-white/10 hover:bg-white/20"}`}
                  >
                    {selected ? "Using" : "Use"}
                  </button>
                  <button
                    type="button"
                    onClick={() => void release(reader)}
                    disabled={busyId === reader.id}
                    className={`${buttonClass} border border-dark-outline text-slate-300 hover:bg-white/10`}
                  >
                    {busyId === reader.id ? "Releasing…" : "Release"}
                  </button>
                </div>
              </div>
            );
          })}
        </div>

        <div className="mt-6 rounded-xl border border-dark-outline bg-uberdark-background/60 p-4">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <p className="font-semibold text-primary-text-highlight">Till screen</p>
              <p className="mt-1 text-xs text-slate-300">
                {event
                  ? `${event.name}'s logo and colours, with ${orgLabel}'s for anything the event doesn't set.`
                  : `${orgLabel}'s logo and colours. Open an event first to use its branding.`}{" "}
                <a href={tillScreenUrl(org, eventKsuid)} target="_blank" rel="noreferrer" className="underline hover:text-primary-text-highlight">
                  Preview
                </a>
              </p>
            </div>
            <button
              type="button"
              onClick={() => void setTillBranding()}
              disabled={!selectedReaderId || branding}
              className={`${buttonClass} shrink-0 bg-white/10 text-primary-text-highlight hover:bg-white/20`}
            >
              {branding ? "Setting…" : "Set till branding"}
            </button>
          </div>
          <p className="mt-2 text-xs text-slate-400">
            {selectedReader
              ? `Changes every till at ${selectedVenue ?? "this till's venue"}, replacing whatever screen they show now.`
              : "Choose a till above first."}
          </p>
        </div>

        <details className="group mt-6 rounded-xl border border-dark-outline bg-uberdark-background/60 p-4" open={data?.readers.length === 0}>
          <summary className="cursor-pointer list-none font-semibold text-primary-text-highlight">
            <span className="group-open:hidden">+ Pair a till</span>
            <span className="hidden group-open:inline">Pair a till</span>
          </summary>

          <ol className="mt-3 list-decimal space-y-1 pl-5 text-sm text-slate-300">
            <li>If the till was used by another organisation, release it there first.</li>
            <li>On the till, swipe in from the left and open <strong>Settings</strong> (admin PIN 07139).</li>
            <li>Tap <strong>Generate pairing code</strong> and type it below.</li>
          </ol>
          <p className="mt-2 text-xs text-slate-400">New tills get the till screen above when they pair.</p>
          {data?.test_mode ? (
            <p className="mt-2 text-xs text-amber-300">
              Test mode: use the code <code className="font-mono">simulated-wpe</code> for a pretend till.
            </p>
          ) : null}

          <div className="mt-4 grid gap-3">
            <input className={inputClass} placeholder="Pairing code, e.g. sepia-cerulean-aqua" value={code} onChange={(e) => setCode(e.target.value)} autoCapitalize="none" autoCorrect="off" />
            <input className={inputClass} placeholder="Name, e.g. Front desk" value={label} onChange={(e) => setLabel(e.target.value)} />
            <select className={inputClass} value={locationId} onChange={(e) => setLocationId(e.target.value)}>
              {data?.locations.map((location) => (
                <option key={location.id} value={location.id}>
                  {location.display_name}
                  {location.address ? ` (${location.address})` : ""}
                </option>
              ))}
              <option value={NEW_LOCATION}>Add a venue…</option>
            </select>
            {newVenue ? (
              <div className="grid gap-3 rounded-lg border border-dark-outline p-3">
                <p className="text-xs text-slate-300">Stripe needs the address the till is used at.</p>
                <input className={inputClass} placeholder="Venue name" value={venue.display_name} onChange={(e) => setVenue({ ...venue, display_name: e.target.value })} />
                <input className={inputClass} placeholder="Address line 1" value={venue.line1} onChange={(e) => setVenue({ ...venue, line1: e.target.value })} />
                <div className="grid grid-cols-2 gap-3">
                  <input className={inputClass} placeholder="Town / city" value={venue.city} onChange={(e) => setVenue({ ...venue, city: e.target.value })} />
                  <input className={inputClass} placeholder="Postcode" value={venue.postal_code} onChange={(e) => setVenue({ ...venue, postal_code: e.target.value })} />
                </div>
              </div>
            ) : null}
            <button
              type="button"
              onClick={() => void pair()}
              disabled={!canPair || pairing}
              className={`${buttonClass} bg-cerise-on-light py-3 text-base text-white hover:bg-cerise-logo`}
            >
              {pairing ? "Pairing…" : "Pair till"}
            </button>
          </div>
        </details>
      </div>
    </div>
  );
}
