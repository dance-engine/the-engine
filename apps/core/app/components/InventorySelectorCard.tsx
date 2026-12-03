'use client'

import Badge from "@dance-engine/ui/Badge";
import { BundleTypeExtended, ItemType } from "@dance-engine/schemas/bundle";
import BuilderCard from "./BuilderCard";

interface InventorySelectorCardProps {
  eventName?: string;
  bundles: BundleTypeExtended[];
  items: ItemType[];
  selectedBundleIds: Set<string>;
  selectedItemIds: Set<string>;
  includedItemIds: Set<string>;
  onToggleBundle: (bundle: BundleTypeExtended) => void;
  onToggleItem: (item: ItemType) => void;
}

const formatCurrency = (value?: number) => {
  if (typeof value !== "number" || Number.isNaN(value)) {
    return null;
  }

  return new Intl.NumberFormat("en-GB", {
    style: "currency",
    currency: "GBP",
  }).format(value / 100);
};

const InventoryButton = ({
  title,
  subtitle,
  price,
  status,
  selected,
  included = false,
  disabled = false,
  onToggle,
}: {
  title: string;
  subtitle?: string;
  price?: number;
  status?: string;
  selected: boolean;
  included?: boolean;
  disabled?: boolean;
  onToggle: () => void;
}) => (
  <button
    type="button"
    onClick={onToggle}
    disabled={disabled}
    className={`w-full rounded-lg border px-4 py-3 text-left transition ${
      selected
        ? "border-keppel-on-light bg-keppel-on-light/5"
        : included
          ? "border-gray-200 dark:border-slate-700 bg-gray-50 dark:bg-white/5"
          : "border-gray-200 dark:border-slate-700 bg-white dark:bg-dark-background hover:border-gray-300 dark:hover:border-slate-600 hover:bg-gray-50 dark:hover:bg-white/5"
    } ${disabled ? "cursor-not-allowed opacity-70" : ""}`}
  >
    <div className="flex items-start justify-between gap-4">
      <div>
        <p className="text-sm font-medium text-gray-900 dark:text-white">{title}</p>
        {subtitle ? <p className="mt-1 text-sm text-gray-600 dark:text-dark-secondary">{subtitle}</p> : null}
      </div>
      <div className="flex items-center gap-2">
        {status ? <Badge>{status}</Badge> : null}
        {price !== undefined ? <span className="text-sm font-medium text-gray-700 dark:text-dark-secondary">{formatCurrency(price)}</span> : null}
      </div>
    </div>
  </button>
);

const InventorySelectorCard = ({
  eventName,
  bundles,
  items,
  selectedBundleIds,
  selectedItemIds,
  includedItemIds,
  onToggleBundle,
  onToggleItem,
}: InventorySelectorCardProps) => {
  const hasInventory = bundles.length > 0 || items.length > 0;

  return (
    <BuilderCard
      title="Includes"
      description={
        eventName
          ? `Choose what is included with this ticket for ${eventName}.`
          : "Choose an event first to see the available options."
      }
    >
      {!eventName ? (
        <p className="rounded-lg border border-dashed border-gray-200 dark:border-slate-700 px-4 py-6 text-sm text-gray-500 dark:text-gray-400">
          Select an event to view what is available.
        </p>
      ) : !hasInventory ? (
        <p className="rounded-lg border border-dashed border-gray-200 dark:border-slate-700 px-4 py-6 text-sm text-gray-500 dark:text-gray-400">
          No options are available for this event right now.
        </p>
      ) : (
        <div className="space-y-6">
          {bundles.length > 0 ? (
            <div>
              <h3 className="text-sm font-semibold text-gray-900 dark:text-white">Bundles</h3>
              <div className="mt-3 space-y-2">
                {bundles.map((bundle) => (
                  <InventoryButton
                    key={bundle.ksuid}
                    title={bundle.name || bundle.ksuid}
                    subtitle={bundle.primary_price_name}
                    price={bundle.primary_price}
                    status={bundle.status}
                    selected={selectedBundleIds.has(bundle.ksuid)}
                    onToggle={() => onToggleBundle(bundle)}
                  />
                ))}
              </div>
            </div>
          ) : null}

          {items.length > 0 ? (
            <div>
              <h3 className="text-sm font-semibold text-gray-900 dark:text-white">Items</h3>
              <div className="mt-3 space-y-2">
                {items.map((item) => {
                  const isSelected = selectedItemIds.has(item.ksuid);
                  const isIncluded = includedItemIds.has(item.ksuid);
                  return (
                    <InventoryButton
                      key={item.ksuid}
                      title={item.name || item.ksuid}
                      subtitle={item.primary_price_name}
                      price={item.primary_price}
                      status={item.status}
                      selected={isSelected}
                      included={isIncluded}
                      onToggle={() => onToggleItem(item)}
                    />
                  );
                })}
              </div>
            </div>
          ) : null}
        </div>
      )}
    </BuilderCard>
  );
};

export default InventorySelectorCard;
