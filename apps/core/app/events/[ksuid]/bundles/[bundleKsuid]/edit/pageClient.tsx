'use client'
import dynamic from "next/dynamic";
import { MapPickerProps, DanceEngineEntity } from '@dance-engine/ui/types'
import DynamicForm from "@dance-engine/ui/form/DynamicForm";
import { bundleSchema, bundleMetadata, ItemType } from "@dance-engine/schemas/bundle";
import Link from "next/link";
import { FieldValues } from "react-hook-form";
import {useOrgContext} from '@dance-engine/utils/OrgContext'
import { useAuth } from '@clerk/nextjs'
import { useRouter } from "next/navigation";
import useClerkSWR from "@dance-engine/utils/clerkSWR";
import { useEffect, useState, useMemo } from "react";
import type { PricingTable } from "@dance-engine/ui/pricingTable";
import IncludesTable from "./IncludesTable";

const MapPicker = dynamic(() => import('@dance-engine/ui/form/fields/MapPicker'), { ssr: false }) as React.FC<MapPickerProps>


const includeLabel = (item: ItemType) =>
  `${item.name} (£${((item.primary_price || 0) / 100).toFixed(2)})${item.status && item.status !== "live" ? ` · ${item.status}` : ""}`

const PageClient = ({ eventKsuid, bundleKsuid }: { eventKsuid?: string; bundleKsuid?: string }) => {
  const router = useRouter()
  const { activeOrg } = useOrgContext() 
  const { getToken } = useAuth()

  const bundlesEndpoint = `${process.env.NEXT_PUBLIC_DANCE_ENGINE_API}/${activeOrg}/${eventKsuid}/bundles`
  const bundleApiUrl = `${bundlesEndpoint}/${bundleKsuid}`
  const defaultEntity = useMemo(() => ({ type: "BUNDLE", ksuid: bundleKsuid }), [bundleKsuid])
  const { data, error, isLoading } = useClerkSWR(activeOrg && bundleKsuid ? bundleApiUrl : null)

  // The event's items are the choices for what the bundle includes.
  const eventUrl = `${process.env.NEXT_PUBLIC_DANCE_ENGINE_API}/${activeOrg}/events/${eventKsuid}`
  const { data: eventData, error: eventError, isLoading: eventLoading } = useClerkSWR(activeOrg && eventKsuid ? eventUrl : null)
  const eventItems: ItemType[] | undefined = useMemo(() => {
    const items = eventData?.event?.items
    if (!items) return eventData ? [] : undefined
    return Array.isArray(items) ? items : Object.values(items)
  }, [eventData])

  // The organisation's own items (Items: a t-shirt, a membership, a course) can be included too. If they can't be
  // loaded, the event's items can still be picked.
  const catalogueUrl = `${process.env.NEXT_PUBLIC_DANCE_ENGINE_API}/${activeOrg}/catalogue/items`
  const { data: catalogueData, error: catalogueError, isLoading: catalogueLoading } = useClerkSWR(activeOrg ? catalogueUrl : null)
  const organisationItems: ItemType[] = useMemo(
    () => ((catalogueData?.items || []) as ItemType[]).filter((item) => item.status !== "archived"),
    [catalogueData],
  )
  if (catalogueError) console.error(catalogueError)

  // With a pricing table set up (at least one column and row), the includes are picked in it.
  const pricingTable = eventData?.event?.pricing_table as PricingTable | undefined
  const hasPricingTable = Boolean(pricingTable?.columns?.length && pricingTable?.rows?.length)

  // Built once the items are known: DynamicForm resets itself when metadata changes.
  const metadata = useMemo(() => ({
    ...bundleMetadata,
    includes: hasPricingTable && pricingTable && eventItems?.length ? {
      customField: ({ value, onChange, error }: { value: unknown; onChange: (value: unknown) => void; error?: string }) => (
        <IncludesTable table={pricingTable} items={eventItems} organisationItems={organisationItems} value={value} onChange={onChange} error={error} />
      ),
    } : {
      checkboxesField: true,
      checkboxOptions: [
        ...(eventItems || []).map((item) => ({ value: item.ksuid, label: includeLabel(item) })),
        ...organisationItems.map((item) => ({ value: item.ksuid, label: `${includeLabel(item)} · organisation item` })),
      ],
      checkboxEmptyMessage: <>This event has no items yet. <Link href={`/events/${eventKsuid}/items/new`} className="underline">Add an item</Link> first, then come back to this bundle.</>,
    },
  }), [eventItems, organisationItems, eventKsuid, hasPricingTable, pricingTable])
  
  const remoteEntity = data || defaultEntity
  
  const [entity, setEntity] = useState({ksuid: ""} as DanceEngineEntity)

  const handleSubmit = async (data: FieldValues) => {
    console.log("Form Submitted:", data, "destination", { orgSlug: activeOrg, url: bundlesEndpoint});
    const {_meta, ...cleanedData} = data
    console.log("Meta", _meta)
    const bundleId = data.ksuid
    try {
      const res = await fetch(bundlesEndpoint, {
        method: "POST",
        headers: { 
          "Content-Type": "application/json",
          Authorization: `Bearer ${await getToken()}`

        },
        body: JSON.stringify({bundles: [cleanedData] }),
      })

      const result = await res.json()
      const storageKey = `${activeOrg}:BUNDLE#${bundleId}`
      const previousCache = JSON.parse(localStorage.getItem(storageKey) || '{}')
      if (!res.ok) {
        const failedCache = JSON.stringify({...previousCache, ...{meta: { saved: 'failed', updated_at: new Date().toISOString()}}})
        localStorage.setItem(storageKey,failedCache)
        console.error("Failed to save",storageKey,failedCache)
        throw new Error(result.message || "Something went wrong")
      } else {
        const savedCache = JSON.stringify({...previousCache, ...{meta: { saved: 'saved', updated_at: new Date().toISOString()}}})
        localStorage.setItem(storageKey,savedCache)
        console.log("Bundle saved!", result, storageKey,savedCache)
        router.push(`/events/${eventKsuid}/bundles`)
      }
     
      
    } catch (err) {
      console.error("Error saving bundle", err)
    }
  };

  useEffect(()=>{
    const blankEntity = {
      entity_type: "BUNDLE",
      ksuid: bundleKsuid,
      version: 1
    } as DanceEngineEntity
    const initEntity = {...blankEntity, ...remoteEntity.bundle}
    setEntity(initEntity)
  },[remoteEntity,bundleKsuid])
  
  if(error) {
    console.error(error)
  }

  if(eventError) {
    console.error(eventError)
    return "Couldn't load this event's items."
  }

  if(isLoading || eventLoading || catalogueLoading || !eventItems || !entity) {
    return "Loading..."
  }

  if(!activeOrg) {
    return "No Active Org"
  }

  

  return !isLoading && entity && entity.ksuid && entity.ksuid != ""
    ? <><DynamicForm 
        schema={bundleSchema} 
        {...(activeOrg ? {orgSlug: activeOrg} : {})} 
        metadata={metadata} 
        onSubmit={handleSubmit}  
        MapComponent={MapPicker} 
        persistKey={entity} 
        data={entity}
      />
        {/* <pre className="max-w-full">{JSON.stringify(entity,null,2)}</pre> */}
      </> 
    : null

  return <pre>{JSON.stringify(entity,null,2)}</pre>
}

export default PageClient
