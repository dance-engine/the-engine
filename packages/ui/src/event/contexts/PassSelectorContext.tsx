import React, {
  createContext,
  useReducer,
  useContext,
  useCallback,
} from "react";
import { BundleTypeExtended, ItemType } from "@dance-engine/schemas/bundle";
import { findCheapestCombination } from "./passCalculator";
import { EventModelType } from "@dance-engine/schemas/events";
import { OrganisationType } from "@dance-engine/schemas/organisation";
import { getPriceInCents, includedItem, isSoldOnItsOwn, PriceTier } from "../lib/eventPricing";

export type PassSelectorState = {
  /**
   * The items the customer asked for: ones they picked, and everything in any pass they ticked.
   * Everything else is worked out from this: the cheapest passes and single items that cover them.
   * Items those passes bring that weren't asked for are only in `included`.
   */
  requested: string[];
  selected: string[];
  selectedPrices: number[];
  selectedTypes: string[];
  included: string[][];
  includedPrices: number[][];
  event: EventModelType | null;
  org: OrganisationType | null;
  pricingTier: PriceTier;
};

export const initialSelection: PassSelectorState = {
  requested: [],
  selected: [],
  selectedTypes: [],
  selectedPrices: [],
  included: [],
  includedPrices: [],
  event: null,
  org: null,
  pricingTier: "standard",
};

export const PassSelectorContext =
  createContext<PassSelectorState>(initialSelection);

type ActionsAPI = {
  toggleBundle: (
    bundle: BundleTypeExtended,
    items: Record<string, ItemType>,
  ) => void;
  toggleItem: (item: ItemType) => void;
  setPricingTier: (tier: PriceTier) => void;
  setSelection: (requested: string[], tier: PriceTier) => void;
  addItem: (id: string) => void;
  removeItem: (id: string) => void;
  reset: () => void;
};
export const PassSelectorActionsContext = createContext<ActionsAPI | undefined>(
  undefined,
);

type Action =
  | {
      type: "toggleBundle";
      bundle: BundleTypeExtended;
      items: Record<string, ItemType>;
    }
  | { type: "toggleItem"; item: ItemType }
  | { type: "setPricingTier"; pricingTier: PriceTier }
  | { type: "setSelection"; requested: string[]; pricingTier: PriceTier }
  | { type: "addItem"; id: string }
  | { type: "removeItem"; id: string }
  | { type: "reset" };

/** Exported for tests. */
export function passSelectorReducer(state: PassSelectorState, action: Action): PassSelectorState {
  const without = (ksuids: string[]) => state.requested.filter((k) => !ksuids.includes(k));
  const plus = (ksuids: string[]) => [...state.requested, ...ksuids.filter((k) => !state.requested.includes(k))];

  switch (action.type) {
    case "toggleBundle": {
      const includes = action.bundle.includes || [];
      // Unticking a chosen pass takes back the items it covers; ticking one asks for all its items.
      const requested = state.selected.includes(action.bundle.ksuid) ? without(includes) : plus(includes);
      return buildBestCombo({ ...state, requested });
    }

    case "toggleItem": {
      const { ksuid } = action.item;
      return buildBestCombo({ ...state, requested: state.requested.includes(ksuid) ? without([ksuid]) : plus([ksuid]) });
    }

    case "removeItem": {
      if (!state.requested.includes(action.id)) return state;
      return buildBestCombo({ ...state, requested: without([action.id]) });
    }

    case "addItem": {
      if (state.requested.includes(action.id)) return state;
      return buildBestCombo({ ...state, requested: plus([action.id]) });
    }

    case "setSelection":
      return buildBestCombo({ ...state, requested: action.requested, pricingTier: action.pricingTier });

    case "setPricingTier":
      return buildBestCombo({ ...state, pricingTier: action.pricingTier });

    case "reset":
      return { ...initialSelection, event: state.event, org: state.org };

    default:
      return state;
  }
}

export function PassSelectorProvider({
  event,
  org,
  children,
}: {
  event: EventModelType;
  org: OrganisationType;
  children: React.ReactNode;
}) {
  const [state, dispatch] = useReducer(passSelectorReducer, {
    ...initialSelection,
    event,
    org,
  });

  const toggleBundle = useCallback(
    (bundle: BundleTypeExtended, items: Record<string, ItemType>) => {
      dispatch({ type: "toggleBundle", bundle, items });
    },
    [],
  );

  const toggleItem = useCallback((item: ItemType) => {
    dispatch({ type: "toggleItem", item });
  }, []);

  const setPricingTier = useCallback((pricingTier: PriceTier) => {
    dispatch({ type: "setPricingTier", pricingTier });
  }, []);

  const setSelection = useCallback((requested: string[], pricingTier: PriceTier) => {
    dispatch({ type: "setSelection", requested, pricingTier });
  }, []);

  const addItem = useCallback((id: string) => {
    dispatch({ type: "addItem", id });
  }, []);

  const removeItem = useCallback((id: string) => {
    dispatch({ type: "removeItem", id });
  }, []);

  const reset = useCallback(() => dispatch({ type: "reset" }), []);

  const actions: ActionsAPI = {
    toggleBundle,
    toggleItem,
    setPricingTier,
    setSelection,
    addItem,
    removeItem,
    reset,
  };

  return (
    <PassSelectorContext.Provider value={state}>
      <PassSelectorActionsContext.Provider value={actions}>
        {children}
      </PassSelectorActionsContext.Provider>
      <pre className="hidden col-span-full mt-6">
        Selected:
        {JSON.stringify(state.selected, null, 2)}
        Included:
        {JSON.stringify(state.included, null, 2)}
      </pre>
    </PassSelectorContext.Provider>
  );
}

export function usePassSelectorState() {
  const ctx = useContext(PassSelectorContext);
  if (!ctx)
    throw new Error(
      "usePassSelectorActions must be used within PassSelectorProvider",
    );
  return ctx;
}
export function usePassSelectorActions() {
  const ctx = useContext(PassSelectorActionsContext);
  if (!ctx)
    throw new Error(
      "usePassSelectorActions must be used within PassSelectorProvider",
    );
  return ctx;
}

/** The cheapest passes and single items that cover the requested items. */
const buildBestCombo = (selectorState: PassSelectorState): PassSelectorState => {
  const { event, pricingTier, requested } = selectorState;
  const price = (ksuid: string) => getPriceInCents(includedItem(event, ksuid), pricingTier);
  const best = findCheapestCombination(
    requested.map((ksuid) => ({ ksuid, primary_price: price(ksuid) }) as ItemType),
    (event?.bundles || []).map((bundle) => ({ ...bundle, primary_price: getPriceInCents(bundle, pricingTier) })),
    // Bundle-only items (and £0 ones) are only ever covered by a bundle. So are the organisation's items a pass
    // includes: an event order can't sell them on their own yet.
    { canBuyAlone: (item) => isSoldOnItsOwn(event?.items?.[item.ksuid]) },
  );
  return {
    ...selectorState,
    // Requested items nothing can provide (no pass has them, and they aren't sold alone) are dropped.
    requested: requested.filter((ksuid) => !best.uncovered?.includes(ksuid)),
    selected: [...best.chosenBundles.map((bundle) => bundle.ksuid), ...best.chosenItems.map((item) => item.ksuid)],
    selectedTypes: [...best.chosenBundles.map(() => "bundle"), ...best.chosenItems.map(() => "item")],
    selectedPrices: [...best.chosenBundles.map((bundle) => bundle.primary_price ?? 0), ...best.chosenItems.map((item) => item.primary_price)],
    included: best.chosenBundles.map((bundle) => bundle.includes || []),
    includedPrices: best.chosenBundles.map((bundle) => (bundle.includes || []).map(price)),
  };
};
