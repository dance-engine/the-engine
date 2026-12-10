'use client'
import { useCallback, useMemo, useState } from "react";
import dynamic from "next/dynamic";
import { useAuth } from '@clerk/nextjs'
import useClerkSWR, { CorsError } from "@dance-engine/utils/clerkSWR";
import { useOrgContext } from "@dance-engine/utils/OrgContext";
import Spinner from "@dance-engine/ui/general/Spinner";
import { IoCloudOffline } from "react-icons/io5";
import { MdModeEdit } from "react-icons/md";
import ActionIconButton from "@dance-engine/ui/actions/ActionIconButton";
import { ItemType } from "@dance-engine/schemas/bundle";
import { useLayoutSearch } from "../components/LayoutSearchContext";

const BasicList = dynamic(() => import('@dance-engine/ui/list/BasicList'), {
  ssr: false,
});

type ListedItem = ItemType & { parent_event_ksuid?: string }

const PageItemsClient = () => {
  const { activeOrg } = useOrgContext();
  const { getToken } = useAuth()
  const { debouncedQuery, setRawQuery } = useLayoutSearch();
  const apiBase = `${process.env.NEXT_PUBLIC_DANCE_ENGINE_API}/${activeOrg}`

  // Organisation items and every event's items, each with its parent_event_ksuid if it has one.
  const { data, error, isLoading, mutate } = useClerkSWR(activeOrg ? `${apiBase}/catalogue/items?include_event_items=true` : null, { suspense: false })
  const { data: eventsData } = useClerkSWR(activeOrg ? `${apiBase}/events` : null, { suspense: false })
  const [pendingByKsuid, setPendingByKsuid] = useState<Record<string, boolean>>({})

  const eventNames = useMemo(() => {
    const names: Record<string, string> = {}
    for (const event of eventsData?.events || []) {
      if (event?.ksuid) names[event.ksuid] = event.name || event.ksuid
    }
    return names
  }, [eventsData])

  const records = useMemo(() => (data?.items || []).map((item: ListedItem) => ({
    ...item,
    event: item.parent_event_ksuid ? (eventNames[item.parent_event_ksuid] || item.parent_event_ksuid) : "Organisation",
  })), [data, eventNames])

  // An event item is managed on its event; an organisation item on its own page.
  const itemsEndpointFor = useCallback((eventKsuid?: string) =>
    eventKsuid ? `${apiBase}/${eventKsuid}/items` : `${apiBase}/catalogue/items`, [apiBase])
  const editPathFor = (ksuid: string, eventKsuid?: string) =>
    eventKsuid ? `/events/${eventKsuid}/items/${ksuid}/edit` : `/items/${ksuid}/edit`

  // Items can only be published (draft to live), the same as event items.
  const publish = useCallback(async (ksuid: string, eventKsuid?: string) => {
    setPendingByKsuid((previous) => ({ ...previous, [ksuid]: true }))
    try {
      const response = await fetch(`${itemsEndpointFor(eventKsuid)}/publish`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${await getToken()}`,
        },
        body: JSON.stringify({ items: [ksuid] }),
      })
      if (!response.ok) {
        throw new Error(`Publish failed with status ${response.status}`)
      }
      await mutate()
    } catch (publishError) {
      console.error(publishError)
    } finally {
      setPendingByKsuid((previous) => ({ ...previous, [ksuid]: false }))
    }
  }, [itemsEndpointFor, getToken, mutate])

  const renderRowActions = useCallback((record: Record<string, unknown>) => {
    const ksuid = String(record?.ksuid || '')
    if (!ksuid) return null
    const eventKsuid = record?.parent_event_ksuid ? String(record.parent_event_ksuid) : undefined
    const isLive = String(record?.status || 'draft').toLowerCase() === 'live'
    const isPending = Boolean(pendingByKsuid[ksuid])
    return (
      <>
        <button
          type="button"
          className="text-white flex items-center justify-center gap-1 bg-dark-background px-1.5 py-1.5 rounded z-0 disabled:opacity-60"
          onClick={() => publish(ksuid, eventKsuid)}
          disabled={isPending || isLive}
          title={isLive ? 'Items currently support publish from draft to live only.' : undefined}
        >
          <span className="text-xs font-medium leading-none">{isPending ? 'Saving...' : isLive ? 'Live' : 'Set Live'}</span>
        </button>
        <ActionIconButton
          href={editPathFor(ksuid, eventKsuid)}
          label="Edit details"
          record_label={` for ${String(record.name)}`}
          icon={<MdModeEdit className='h-5 w-5' />}
        />
      </>
    )
  }, [pendingByKsuid, publish])

  if (!activeOrg) {
    return <div className="px-4 py-4 text-gray-600 dark:text-dark-secondary">No active organization selected</div>;
  }

  if (isLoading) {
    return (
      <div className="flex items-center gap-2 px-4 py-4 bg-pear-on-light text-gray-900 dark:text-white font-semibold w-full">
        <Spinner className="w-5 h-5" /> Loading items...
      </div>
    );
  }

  if (error) {
    return (
      <div className="flex items-center gap-2 px-4 py-4 bg-red-800 text-white w-full">
        <IoCloudOffline className="w-6 h-6" />
        {error instanceof CorsError ? "Failed to load items (CORS error)" : "Failed to load items"}
      </div>
    );
  }

  return (
    <div className="w-full space-y-4 pt-6">
      <BasicList
        entity="ITEM"
        columns={["name", "event", "status", "primary_price", "primary_price_name"]}
        formats={[undefined, undefined, undefined, "currency", undefined]}
        records={records as Record<string, unknown>[]}
        activeOrg={activeOrg || ''}
        searchQuery={debouncedQuery}
        onClearSearch={() => setRawQuery('')}
        showEditAction={false}
        showDeleteAction={false}
        rowActions={renderRowActions}
      />
    </div>
  );
};

export default PageItemsClient;
