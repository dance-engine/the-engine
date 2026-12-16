"use client";

import { SignInButton, SignOutButton, useAuth, useUser } from "@clerk/nextjs";
import type { ItemType } from "@dance-engine/schemas/bundle";
import { createEvent, type EventModelType } from "@dance-engine/schemas/events";
import useClerkSWR from "@dance-engine/utils/clerkSWR";
import { useEffect, useMemo, useState, type ReactNode } from "react";
import DataLoading from "./components/DataLoading";
import EposHeader from "./components/EposHeader";
import SelectionList from "./components/SelectionList";
import TillChip from "./components/TillChip";
import TillManager from "./components/TillManager";
import TillScreen from "./components/TillScreen";
import { apiBaseUrl } from "./lib/eposApi";
import { formatEventDate, formatOrgLabel, includesEposPermission } from "./lib/format";
import { getLastPlace, saveLastPlace } from "./lib/storage";
import { useTill } from "./lib/useTill";
import type { EposEventSummary, EventsApiEvent, OrgPermissions, PublicOrganisation } from "./types/epos";

export const dynamic = "force-dynamic";

const hasClerkKey = Boolean(process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY);

/** Stands in for an event ksuid when selling the organisation's own items with no event. */
const SHOP = "shop";

/** Organisation items the till can show: on sale, or sold out (shown greyed out). */
const isShownOrgItem = (item: ItemType) => item.status === "live" || item.status === "sold_out";

/** Live events whose tickets we sell. Listings and external events have nothing to sell here. */
const isSellableEvent = (event: EventsApiEvent) =>
  (event.status ?? "").toLowerCase() === "live" && (!event.booking_mode || event.booking_mode === "hosted");

function EposWorkspace({ authAction }: { authAction: ReactNode }) {
  const { user, isLoaded } = useUser();
  const [selectedOrg, setSelectedOrg] = useState("");
  const [selectedEvent, setSelectedEvent] = useState("");
  const [showTills, setShowTills] = useState(false);
  const till = useTill(selectedOrg);

  const orgPermissions = useMemo(() => {
    const organisations = (user?.publicMetadata as { organisations?: unknown } | undefined)?.organisations;
    return organisations && typeof organisations === "object" ? (organisations as OrgPermissions) : {};
  }, [user?.publicMetadata]);

  const wildcardRoles = orgPermissions["*"];
  // Same as the API: "*" with no roles listed is a super admin.
  const hasWildcard = "*" in orgPermissions && (!wildcardRoles?.length || includesEposPermission(wildcardRoles));
  const allowedOrgs = useMemo(
    () =>
      Object.entries(orgPermissions)
        .filter(([org, roles]) => org !== "*" && includesEposPermission(roles))
        .map(([org]) => org)
        .sort(),
    [orgPermissions],
  );
  const canSell = hasWildcard || allowedOrgs.length > 0;

  const { data: organisationsResponse, isLoading: loadingOrganisations } = useClerkSWR(
    hasWildcard && apiBaseUrl ? `${apiBaseUrl}/public/organisations` : null,
    { suspense: false },
  );

  const orgItems = useMemo(() => {
    if (!hasWildcard) return allowedOrgs.map((org) => ({ id: org, label: formatOrgLabel(org) }));
    const organisations = (organisationsResponse as { organisations?: PublicOrganisation[] } | undefined)?.organisations ?? [];
    return organisations
      .filter((org) => org.organisation?.trim())
      .map((org) => ({ id: org.organisation!.trim(), label: org.name?.trim() || formatOrgLabel(org.organisation!) }))
      .sort((a, b) => a.label.localeCompare(b.label));
  }, [allowedOrgs, hasWildcard, organisationsResponse]);

  // Go straight back to where this till was, or to the only organisation the user can sell for.
  useEffect(() => {
    if (!isLoaded || !canSell || selectedOrg) return;
    const last = getLastPlace();
    if (last && (hasWildcard || allowedOrgs.includes(last.org))) {
      setSelectedOrg(last.org);
      setSelectedEvent(last.event ?? "");
    } else if (!hasWildcard && allowedOrgs.length === 1) {
      setSelectedOrg(allowedOrgs[0]!);
    }
  }, [allowedOrgs, canSell, hasWildcard, isLoaded, selectedOrg]);

  const choose = (org: string, event = "") => {
    setSelectedOrg(org);
    setSelectedEvent(event);
    saveLastPlace(org ? { org, event: event || undefined } : null);
  };

  const { data: eventsResponse, isLoading: loadingEvents } = useClerkSWR(
    selectedOrg && apiBaseUrl ? `${apiBaseUrl}/public/${selectedOrg}/events` : null,
    { suspense: false },
  );
  const events = useMemo<EposEventSummary[]>(() => {
    const list = (eventsResponse as { events?: EventsApiEvent[] } | undefined)?.events ?? [];
    return list
      .filter((event) => event.ksuid && event.name && isSellableEvent(event))
      .map((event) => ({ id: event.ksuid!, name: event.name!, startsAt: event.starts_at ?? null }))
      .sort((a, b) => (a.startsAt ?? "9999").localeCompare(b.startsAt ?? "9999"));
  }, [eventsResponse]);

  // The organisation's own items (class passes, vouchers, t-shirts): sold in the shop, or with an event's tickets.
  const { data: orgItemsResponse, isLoading: loadingOrgItems } = useClerkSWR(
    selectedOrg && apiBaseUrl ? `${apiBaseUrl}/public/${selectedOrg}/catalogue/items` : null,
    { suspense: false },
  );
  const shopItems = useMemo<ItemType[]>(
    () => ((orgItemsResponse as { items?: ItemType[] } | undefined)?.items ?? []).filter(isShownOrgItem),
    [orgItemsResponse],
  );

  const isShop = selectedEvent === SHOP;
  const { data: eventResponse, error: eventError, isLoading: loadingEvent } = useClerkSWR(
    selectedOrg && selectedEvent && !isShop && apiBaseUrl ? `${apiBaseUrl}/public/${selectedOrg}/events/${selectedEvent}` : null,
    { suspense: false, revalidateOnFocus: false },
  );
  const event = useMemo<EventModelType | null>(() => {
    const raw = (eventResponse as { event?: Parameters<typeof createEvent>[0] } | undefined)?.event;
    return raw ? createEvent(raw) : null;
  }, [eventResponse]);

  // Opening an event on a device without a till goes straight to choosing or pairing one.
  useEffect(() => {
    if (selectedEvent && till.loaded && !till.reader) setShowTills(true);
  }, [selectedEvent, till.loaded, till.reader]);

  const orgLabel = orgItems.find((org) => org.id === selectedOrg)?.label ?? formatOrgLabel(selectedOrg);

  return (
    <>
      <EposHeader
        tillAction={selectedOrg && canSell ? <TillChip reader={till.reader} loaded={till.loaded} onClick={() => setShowTills(true)} /> : null}
        authAction={authAction}
      />
      {renderContent()}
      {showTills && selectedOrg ? (
        <TillManager
          org={selectedOrg}
          orgLabel={orgLabel}
          event={selectedEvent && !isShop && event ? { ksuid: selectedEvent, name: event.name } : undefined}
          selectedReader={till.reader}
          onSelect={till.choose}
          onClose={() => setShowTills(false)}
        />
      ) : null}
    </>
  );

  function renderContent() {
    if (!isLoaded) {
      return <DataLoading message="Loading..." tone="light" fullHeight />;
    }

    if (!canSell) {
      return (
        <div className="m-4 rounded-2xl border border-red-200 bg-red-50 p-6 text-red-800">
          <h2 className="text-xl font-semibold">No EPOS permission</h2>
          <p className="mt-2 text-sm">
            Ask a Dance Engine admin to give your account the
            <span className="mx-1 rounded bg-red-100 px-2 py-1 font-mono text-xs">epos</span>
            role for your organisation.
          </p>
        </div>
      );
    }

    if (!selectedOrg) {
      return (
        <SelectionList
          title="Choose organisation"
          items={orgItems}
          loading={hasWildcard ? loadingOrganisations : false}
          onSelect={(org) => choose(org)}
        />
      );
    }

    if (!selectedEvent) {
      return (
        <SelectionList
          title="Choose event"
          subtitle={orgLabel}
          onBack={() => choose("")}
          items={[
            ...(shopItems.length > 0
              ? [{ id: SHOP, label: "Shop", description: `${orgLabel}'s own items, without an event` }]
              : []),
            ...events.map((e) => ({ id: e.id, label: e.name, description: formatEventDate(e.startsAt) })),
          ]}
          loading={loadingEvents || loadingOrgItems}
          emptyLabel="No live events to sell for"
          onSelect={(eventId) => choose(selectedOrg, eventId)}
        />
      );
    }

    if (isShop) {
      return (
        <TillScreen
          org={selectedOrg}
          orgLabel={orgLabel}
          event={null}
          orgItems={shopItems}
          reader={till.reader}
          onNeedTill={() => setShowTills(true)}
          onBack={() => choose(selectedOrg)}
        />
      );
    }

    if (loadingEvent && !event) {
      return <DataLoading message="Loading tickets..." tone="light" fullHeight />;
    }

    if (!event || eventError) {
      return (
        <SelectionList
          title="Event not available"
          subtitle="It may have ended or been taken off sale."
          onBack={() => choose(selectedOrg)}
          items={[]}
          emptyLabel="Choose another event"
          onSelect={() => undefined}
        />
      );
    }

    return (
      <TillScreen
        org={selectedOrg}
        orgLabel={orgLabel}
        event={event}
        orgItems={shopItems}
        reader={till.reader}
        onNeedTill={() => setShowTills(true)}
        onBack={() => choose(selectedOrg)}
      />
    );
  }
}

const headerButtonClass =
  "rounded-md border border-dark-outline bg-white/10 px-3 py-1.5 text-xs font-semibold text-primary-text transition hover:bg-white/20";

export default function Home() {
  // Without a Clerk key the layout has no ClerkProvider, so Clerk's hooks can't run: say what's missing instead.
  if (!hasClerkKey) {
    return (
      <main className="mx-auto max-w-3xl p-8">
        <section className="rounded-2xl border border-amber-300 bg-amber-50 p-6 text-amber-900">
          <h1 className="text-xl font-semibold">EPOS requires Clerk configuration</h1>
          <p className="mt-2 text-sm">Set NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY for this app.</p>
        </section>
      </main>
    );
  }

  return <SignedInHome />;
}

function SignedInHome() {
  const { isSignedIn } = useAuth();

  return (
    <main className="flex min-h-screen w-full flex-col">
      {isSignedIn ? (
        <EposWorkspace
          authAction={
            <SignOutButton>
              <button className={headerButtonClass}>Sign out</button>
            </SignOutButton>
          }
        />
      ) : (
        <>
          <EposHeader
            authAction={
              <SignInButton>
                <button className={headerButtonClass}>Sign in</button>
              </SignInButton>
            }
          />
          <p className="p-5 text-sm text-primary-text">Sign in with an account that has the EPOS role to sell tickets.</p>
        </>
      )}
    </main>
  );
}
