'use client'
import { useCallback, useEffect, useState } from "react";
import useClerkSWR from "@dance-engine/utils/clerkSWR";
import { useOrgContext } from "@dance-engine/utils/OrgContext";
import { useAuth } from '@clerk/nextjs'
import Spinner from "@dance-engine/ui/general/Spinner";
import { IoCloudOffline } from "react-icons/io5";
import { MdCheckCircle, MdPublish, MdSync, MdUnpublished } from "react-icons/md";
import { CorsError } from "@dance-engine/utils/clerkSWR";
import { BundleTypeExtended, ItemType } from "@dance-engine/schemas/bundle";
import dynamic from "next/dynamic";
import { useLayoutSearch } from "../../../components/LayoutSearchContext";

const BasicList = dynamic(() => import('@dance-engine/ui/list/BasicList'), {
  ssr: false,
});

type StatusAction = "set-live" | "set-draft" | "live";

const statusActionStyles: Record<StatusAction, { className: string; icon: React.ReactNode; label: string }> = {
  // Publishing is the main thing to do with a draft: brand colour.
  "set-live": { className: "bg-cerise-on-light text-white hover:opacity-90", icon: <MdPublish className="h-4 w-4" />, label: "Set Live" },
  // Taking something off sale: amber, as a caution.
  "set-draft": { className: "bg-amber-500 text-amber-950 hover:bg-amber-400", icon: <MdUnpublished className="h-4 w-4" />, label: "Set Draft" },
  // Already live and can't go back: a green badge rather than a button.
  "live": {
    className: "bg-green-100 text-green-800 ring-1 ring-inset ring-green-600/30 dark:bg-green-500/15 dark:text-green-300 dark:ring-green-400/30",
    icon: <MdCheckCircle className="h-4 w-4" />,
    label: "Live",
  },
};

/** The publish control on a bundle or item row: colour and icon show what it does (or that it's live). */
const StatusActionButton = ({
  action,
  pending,
  onClick,
  title,
}: {
  action: StatusAction;
  pending: boolean;
  onClick?: () => void;
  title?: string;
}) => {
  const style = statusActionStyles[action];
  const isBadge = action === "live";
  return (
    <button
      type="button"
      className={`flex items-center justify-center gap-1 rounded px-2 py-1.5 z-0 text-xs font-semibold leading-none disabled:opacity-60 ${style.className} ${isBadge ? "cursor-default" : ""}`}
      onClick={onClick}
      disabled={pending || isBadge}
      title={title}
    >
      {pending ? <MdSync className="h-4 w-4 animate-spin" /> : style.icon}
      <span>{pending ? "Saving…" : style.label}</span>
    </button>
  );
};

interface BundlesClientProps {
  ksuid: string;
}

const PageBundlesClient = ({ ksuid }: BundlesClientProps) => {
  const { activeOrg } = useOrgContext();
  const { getToken } = useAuth()
  const { debouncedQuery, setRawQuery } = useLayoutSearch();
  const baseUrl = `${process.env.NEXT_PUBLIC_DANCE_ENGINE_API}/{org}/events/${ksuid}`;
  const eventUrl = baseUrl.replace('/{org}', activeOrg ? `/${activeOrg}` : '');

  const { data: eventData, error, isLoading, mutate } = useClerkSWR(
    activeOrg ? eventUrl : null,
    { suspense: false }
  );

  const [bundles, setBundles] = useState<BundleTypeExtended[]>([]);
  const [items, setItems] = useState<ItemType[]>([]);
  const [pendingActionByRecord, setPendingActionByRecord] = useState<Record<string, boolean>>({});
  const [actionError, setActionError] = useState<string | null>(null);

  useEffect(() => {
    if (eventData?.event) {
      const { bundles: eventBundles = [], items: eventItems = [] } = eventData.event;
      setBundles(Array.isArray(eventBundles) ? eventBundles : Object.values(eventBundles || {}));
      setItems(Array.isArray(eventItems) ? eventItems : Object.values(eventItems || {}));
    }
  }, [eventData]);

  const toggleLiveState = useCallback(
    async (entityType: 'items' | 'bundles', record: Record<string, unknown>) => {
      if (!activeOrg) return

      const recordKsuid = String(record?.ksuid || '')
      if (!recordKsuid) return

      const status = String(record?.status || 'draft').toLowerCase()
      const isLive = status === 'live'
      const isItem = entityType === 'items'

      if (isItem && isLive) {
        console.warn('Items currently support publish only from draft to live.')
        return
      }

      const apiBaseUrl = process.env.NEXT_PUBLIC_DANCE_ENGINE_API ?? ''
      const endpointBase = `${apiBaseUrl}/${activeOrg}/${ksuid}/${entityType}`
      const requestUrl = isLive ? endpointBase : `${endpointBase}/publish`
      const requestMethod = isLive ? 'PUT' : 'POST'
      const requestBody = isLive
        ? { [entityType]: [{ ...record, status: 'draft' }] }
        : { [entityType]: [recordKsuid] }

      setPendingActionByRecord((previous) => ({ ...previous, [recordKsuid]: true }))
      setActionError(null)

      try {
        const response = await fetch(requestUrl, {
          method: requestMethod,
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${await getToken()}`,
          },
          body: JSON.stringify(requestBody),
        })

        if (!response.ok) {
          // The API says why (e.g. an item sold on its own needs a price): show that.
          const result = await response.json().catch(() => ({}))
          const reason = result?.failed_items?.[0]?.reason || result?.message
          setActionError(`${String(record?.name || 'This')} couldn't be ${isLive ? 'set to draft' : 'made live'}: ${reason || `the server said ${response.status}`}`)
          throw new Error(`Status toggle failed with status ${response.status}`)
        }

        await mutate()
      } catch (toggleError) {
        console.error(toggleError)
      } finally {
        setPendingActionByRecord((previous) => ({ ...previous, [recordKsuid]: false }))
      }
    },
    [activeOrg, getToken, ksuid, mutate]
  )

  const renderBundleRowActions = useCallback(
    (record: Record<string, unknown>) => {
      const recordKsuid = String(record?.ksuid || '')
      if (!recordKsuid) return null

      const status = String(record?.status || 'draft').toLowerCase()
      const isLive = status === 'live'
      const isPending = Boolean(pendingActionByRecord[recordKsuid])

      return (
        <StatusActionButton
          action={isLive ? "set-draft" : "set-live"}
          pending={isPending}
          onClick={() => toggleLiveState('bundles', record)}
        />
      )
    },
    [pendingActionByRecord, toggleLiveState]
  )

  const renderItemRowActions = useCallback(
    (record: Record<string, unknown>) => {
      const recordKsuid = String(record?.ksuid || '')
      if (!recordKsuid) return null

      const status = String(record?.status || 'draft').toLowerCase()
      const isLive = status === 'live'
      const isPending = Boolean(pendingActionByRecord[recordKsuid])
      return (
        <StatusActionButton
          action={isLive ? "live" : "set-live"}
          pending={isPending}
          onClick={() => toggleLiveState('items', record)}
          title={isLive ? 'Items currently support publish from draft to live only.' : undefined}
        />
      )
    },
    [pendingActionByRecord, toggleLiveState]
  )

  if (!activeOrg) {
    return <div className="px-4 py-4 text-gray-600 dark:text-dark-secondary">No active organization selected</div>;
  }

  if (isLoading) {
    return (
      <div className="flex items-center gap-2 px-4 py-4 bg-pear-on-light text-gray-900 dark:text-white font-semibold w-full">
        <Spinner className="w-5 h-5" /> Loading event...
      </div>
    );
  }

  if (error) {
    return (
      <div className="flex items-center gap-2 px-4 py-4 bg-red-800 text-white w-full">
        <IoCloudOffline className="w-6 h-6" />
        {error instanceof CorsError ? "Failed to load event (CORS error)" : "Failed to load event"}
      </div>
    );
  }

  return (
    <div className="w-full space-y-8">
      {actionError ? (
        <div role="alert" className="mx-4 lg:mx-8 flex items-start justify-between gap-4 rounded-md bg-red-50 px-4 py-3 text-sm text-red-800 dark:bg-red-950/40 dark:text-red-200">
          <span>{actionError}</span>
          <button type="button" className="font-semibold underline" onClick={() => setActionError(null)}>Dismiss</button>
        </div>
      ) : null}
      {/* Bundles Section */}
      <div className="space-y-4">
        <h2 className="text-lg font-semibold text-gray-900 dark:text-white px-4 lg:px-8">Bundles ({bundles.length})</h2>
        <BasicList 
          entity="BUNDLE"
          columns={["name", "status", "primary_price", "primary_price_name","ksuid"]}
          formats={[undefined, undefined, "currency", undefined, undefined]}
          records={bundles as Record<string, unknown>[]}
          activeOrg={activeOrg || ''}
          parentKsuid={ksuid}
          parentEntityName="event"
          searchQuery={debouncedQuery}
          onClearSearch={() => setRawQuery('')}
          rowActions={renderBundleRowActions}
        />
      </div>

      {/* Items Section */}
      <div className="space-y-4">
        <h2 className="text-lg font-semibold text-gray-900 dark:text-white px-4 lg:px-8">Items ({items.length})</h2>
        <BasicList 
          entity="ITEM"
          columns={["name", "status", "primary_price", "primary_price_name"]}
          formats={[undefined, undefined, "currency", undefined]}
          records={items as Record<string, unknown>[]}
          activeOrg={activeOrg || ''}
          parentKsuid={ksuid}
          parentEntityName="event"
          searchQuery={debouncedQuery}
          onClearSearch={() => setRawQuery('')}
          rowActions={renderItemRowActions}
        />
      </div>
    </div>
  );
};

export default PageBundlesClient;
