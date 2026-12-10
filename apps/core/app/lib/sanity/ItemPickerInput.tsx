"use client";

import { Select, Stack, Text } from "@sanity/ui";
import useClerkSWR from "@dance-engine/utils/clerkSWR";
import { useOrgContext } from "@dance-engine/utils/OrgContext";
import { set, unset, type StringInputProps } from "sanity";

type CatalogueItem = { ksuid: string; name?: string; status?: string; primary_price?: number };

const formatPrice = (pence?: number) => (typeof pence === "number" ? ` · £${(pence / 100).toFixed(2)}` : "");

// Picks one of the organisation's own items (core → Items, not event items), stored as its ksuid.
// Draft items can be picked, but the website only shows an item once it is live.
export function ItemPickerInput(props: StringInputProps) {
  const { value, onChange, readOnly, elementProps } = props;
  const { activeOrg } = useOrgContext();
  const { data, error, isLoading } = useClerkSWR(
    activeOrg ? `${process.env.NEXT_PUBLIC_DANCE_ENGINE_API}/${activeOrg}/catalogue/items` : null,
    { suspense: false },
  );
  const items: CatalogueItem[] = (data?.items || []).filter((item: CatalogueItem) => item.status !== "archived");
  const selected = items.find((item) => item.ksuid === value);
  const isMissing = Boolean(value) && !isLoading && !selected;

  return (
    <Stack space={2}>
      <Select
        id={elementProps.id}
        onBlur={elementProps.onBlur}
        onFocus={elementProps.onFocus}
        disabled={readOnly || isLoading}
        value={value || ""}
        onChange={(event) => {
          const next = event.currentTarget.value;
          onChange(next ? set(next) : unset());
        }}
      >
        <option value="">
          {isLoading ? "Loading items…" : items.length > 0 ? "Choose an item…" : "Add an item in Items first"}
        </option>
        {items.map((item) => (
          <option key={item.ksuid} value={item.ksuid}>
            {item.name || "Untitled"}{formatPrice(item.primary_price)}{item.status !== "live" ? ` (${item.status || "draft"})` : ""}
          </option>
        ))}
        {isMissing && <option value={value}>{value} (no longer available)</option>}
      </Select>
      {error && <Text size={1} muted>Couldn&apos;t load the organisation&apos;s items.</Text>}
      {selected && selected.status !== "live" && (
        <Text size={1} muted>⚠ This item is {selected.status || "draft"}: the website won&apos;t show it until it&apos;s set live.</Text>
      )}
    </Stack>
  );
}
