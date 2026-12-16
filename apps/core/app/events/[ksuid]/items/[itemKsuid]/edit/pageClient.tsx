'use client'
import DynamicForm from "@dance-engine/ui/form/DynamicForm";
import { itemSchema, itemMetadata } from "@dance-engine/schemas/item";
import { FieldValues } from "react-hook-form";
import { useOrgContext } from '@dance-engine/utils/OrgContext'
import { useAuth } from '@clerk/nextjs'
import { useRouter, useSearchParams } from "next/navigation";
import useClerkSWR from "@dance-engine/utils/clerkSWR";
import { useEffect, useState, useMemo } from "react";
import { DanceEngineEntity } from '@dance-engine/ui/types'
// Shown for reference only: stripe_account_id is the organisation's, and is never saved on the item.
const formSchema = itemSchema.extend({
  stripe_account_id: itemSchema.shape.stripe_product_id, // an optional string
})
// Items sold on their own go through Stripe, which needs a price. Bundle-only items (not_purchaseable) may be £0.
const formResolverSchema = formSchema.superRefine((item, ctx) => {
  if (!item.not_purchaseable && !(typeof item.primary_price === "number" && item.primary_price > 0)) {
    ctx.addIssue({
      code: "custom",
      path: ["primary_price"],
      message: "Items sold on their own need a price. If it only comes in a bundle, tick Not purchaseable and it can be £0.",
    })
  }
})
const formMetadata = {
  ...itemMetadata,
  stripe_product_id: { info: true },
  stripe_account_id: { info: true },
}

/**
 * Edits an event's item, or an organisation-level (catalogue) item when no eventKsuid is given.
 */
const PageClient = ({ eventKsuid, itemKsuid }: { eventKsuid?: string; itemKsuid?: string }) => {
  const router = useRouter()
  const { activeOrg } = useOrgContext()
  const { getToken } = useAuth()

  const itemsEndpoint = eventKsuid
    ? `${process.env.NEXT_PUBLIC_DANCE_ENGINE_API}/${activeOrg}/${eventKsuid}/items`
    : `${process.env.NEXT_PUBLIC_DANCE_ENGINE_API}/${activeOrg}/catalogue/items`
  const listPath = eventKsuid ? `/events/${eventKsuid}/bundles` : `/items`
  const newItemPath = eventKsuid ? `/events/${eventKsuid}/items/new` : `/items/new`
  // Set when the previous item was saved with "Save and add another".
  const justAdded = useSearchParams().get("added")
  const itemApiUrl = `${itemsEndpoint}/${itemKsuid}`
  const defaultEntity = useMemo(() => ({ type: "ITEM", ksuid: itemKsuid }), [itemKsuid])
  const { data, error, isLoading } = useClerkSWR(
    activeOrg && itemKsuid ? itemApiUrl : null
  )

  const remoteEntity = data || defaultEntity

  // With no account, Stripe products and checkouts land on the platform's own account.
  const { data: settingsData, isLoading: settingsLoading } = useClerkSWR(
    activeOrg ? `${process.env.NEXT_PUBLIC_DANCE_ENGINE_API}/${activeOrg}/settings` : null
  )
  const stripeAccountId = settingsData?.organisation?.account_id || "None (platform account)"

  const [entity, setEntity] = useState({ ksuid: "" } as DanceEngineEntity)

  const handleSubmit = (data: FieldValues) => save(data, listPath)
  const handleSaveAndAddAnother = (data: FieldValues) =>
    save(data, `${newItemPath}?added=${encodeURIComponent(String(data.name || "Item"))}`)

  const save = async (data: FieldValues, nextPath: string) => {
    console.log("Form Submitted:", data, "destination", { orgSlug: activeOrg, url: itemsEndpoint })
    const { _meta, ...cleanedData } = data
    delete cleanedData.stripe_account_id // display only, belongs to the organisation
    console.log("Meta", _meta)
    const itemId = data.ksuid
    try {
      const res = await fetch(itemsEndpoint, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${await getToken()}`
        },
        body: JSON.stringify({ items: [cleanedData] }),
      })

      const result = await res.json()
      const storageKey = `${activeOrg}:ITEM#${itemId}`
      const previousCache = JSON.parse(localStorage.getItem(storageKey) || '{}')
      if (!res.ok) {
        const failedCache = JSON.stringify({ ...previousCache, ...{ meta: { saved: 'failed', updated_at: new Date().toISOString() } } })
        localStorage.setItem(storageKey, failedCache)
        console.error("Failed to save", storageKey, failedCache)
        throw new Error(result.message || "Something went wrong")
      } else {
        const savedCache = JSON.stringify({ ...previousCache, ...{ meta: { saved: 'saved', updated_at: new Date().toISOString() } } })
        localStorage.setItem(storageKey, savedCache)
        console.log("Item saved!", result, storageKey, savedCache)
        router.push(nextPath)
      }
    } catch (err) {
      console.error("Error saving item", err)
    }
  }

  useEffect(() => {
    const blankEntity = {
      entity_type: "ITEM",
      ksuid: itemKsuid,
      version: 1
    } as DanceEngineEntity
    const initEntity = { ...blankEntity, ...remoteEntity.item, stripe_account_id: stripeAccountId }
    setEntity(initEntity)
  }, [remoteEntity, itemKsuid, stripeAccountId])

  if (error) {
    console.error(error)
  }

  if (isLoading || settingsLoading || !entity) {
    return "Loading..."
  }

  if (!activeOrg) {
    return "No Active Org"
  }

  // A new item (nothing saved under this ksuid yet) can be saved straight into the next one.
  const isNewItem = !data?.item

  return !isLoading && entity && entity.ksuid && entity.ksuid !== ""
    ? (
      <>
      {justAdded && isNewItem ? (
        <p role="status" className="mb-4 rounded-md bg-green-50 px-4 py-3 text-sm text-green-800 dark:bg-green-950/40 dark:text-green-200">
          Saved &ldquo;{justAdded}&rdquo;. Add the next one, or <a href={listPath} className="font-semibold underline">go back to the list</a>.
        </p>
      ) : null}
      <DynamicForm
        schema={formSchema}
        resolverSchema={formResolverSchema}
        {...(activeOrg ? { orgSlug: activeOrg } : {})}
        metadata={formMetadata}
        onSubmit={handleSubmit}
        persistKey={entity}
        data={entity}
        {...(isNewItem ? { secondarySubmit: { label: "Save and add another", onSubmit: handleSaveAndAddAnother } } : {})}
      />
      </>
    )
    : null
}

export default PageClient
