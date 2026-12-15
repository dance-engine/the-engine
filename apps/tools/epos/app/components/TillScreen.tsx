"use client";

import type { BundleTypeExtended, ItemType } from "@dance-engine/schemas/bundle";
import { createEvent, type EventModelType } from "@dance-engine/schemas/events";
import type { OrganisationType } from "@dance-engine/schemas/organisation";
import {
  PassSelectorProvider,
  usePassSelectorActions,
  usePassSelectorState,
} from "@dance-engine/ui/PassSelectorContext";
import { getPriceInCents, getPriceName, hasStudentPricing, isSoldOnItsOwn } from "@dance-engine/ui/event/lib/eventPricing";
import { useCallback, useEffect, useMemo, useState } from "react";
import { errorMessage, useEposApi } from "../lib/eposApi";
import { formatPounds, isValidEmail } from "../lib/format";
import { getSavedSale, saveSale } from "../lib/storage";
import type { CustomerDetails, EposCustomer, EposLineItem, Quote, Reader, Sale } from "../types/epos";
import CustomerDetailsPrompt from "./CustomerDetailsPrompt";
import PaymentOverlay from "./PaymentOverlay";
import TopActionBar from "./TopActionBar";

type TillScreenProps = {
  org: string;
  orgLabel: string;
  /** The event being sold, or null for the shop: the organisation's own items, with no event or ticket. */
  event: EventModelType | null;
  /** Organisation items (class passes, vouchers, t-shirts), sold on their own or alongside an event's tickets. */
  orgItems: ItemType[];
  /** This device's till, chosen from the header. */
  reader: Reader | null;
  onNeedTill: () => void;
  onBack: () => void;
};

const emptyCustomer: EposCustomer = { name: "", email: "", phone: "" };

// The basket's pass selector needs an event; the shop has none, so it gets an empty one.
const SHOP_EVENT = createEvent({ ksuid: "", name: "Shop", items: {}, bundles: [] } as unknown as Parameters<typeof createEvent>[0]);

const inputClass =
  "w-full rounded-lg border border-dark-outline bg-uberdark-background px-3 py-2.5 text-base text-primary-text-highlight placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-cerise-logo";

export default function TillScreen({ org, orgLabel, event, orgItems, reader, onNeedTill, onBack }: TillScreenProps) {
  const [sale, setSale] = useState<Sale | null>(() => getSavedSale<Sale>(org));
  // Changing the key remounts the basket, which is how it is emptied between customers.
  const [basketKey, setBasketKey] = useState(0);
  const [customer, setCustomer] = useState<EposCustomer>(emptyCustomer);
  const [code, setCode] = useState("");

  const updateSale = useCallback(
    (next: Sale | null) => {
      setSale(next);
      // Remember an unfinished sale so a refresh picks it back up.
      saveSale(org, next && next.status !== "succeeded" && next.status !== "canceled" ? next : null);
    },
    [org],
  );

  const onPaid = () => {
    updateSale(null);
    setCustomer(emptyCustomer);
    setCode("");
    setBasketKey((key) => key + 1);
  };

  const pseudoOrg = useMemo(() => ({ organisation: org, name: orgLabel }) as unknown as OrganisationType, [org, orgLabel]);
  const tillName = reader ? reader.label || reader.serial_number || "Till" : "No till";

  return (
    <section className="flex min-h-0 flex-1 flex-col">
      <TopActionBar title={event ? event.name : "Shop"} subtitle={orgLabel} onBack={onBack} />

      <PassSelectorProvider key={basketKey} event={event ?? SHOP_EVENT} org={pseudoOrg}>
        <Basket
          org={org}
          orgLabel={orgLabel}
          event={event}
          orgItems={orgItems}
          reader={reader}
          customer={customer}
          onCustomerChange={setCustomer}
          code={code}
          onCodeChange={setCode}
          onNeedTill={onNeedTill}
          onSaleStarted={updateSale}
          saleInProgress={Boolean(sale)}
        />
      </PassSelectorProvider>

      {sale ? (
        <PaymentOverlay
          org={org}
          sale={sale}
          tillName={tillName}
          simulated={Boolean(reader?.simulated)}
          onChange={updateSale}
          onPaid={onPaid}
          onClosed={() => updateSale(null)}
        />
      ) : null}
    </section>
  );
}

type BasketProps = {
  org: string;
  orgLabel: string;
  event: EventModelType | null;
  orgItems: ItemType[];
  reader: Reader | null;
  customer: EposCustomer;
  onCustomerChange: (customer: EposCustomer) => void;
  code: string;
  onCodeChange: (code: string) => void;
  onNeedTill: () => void;
  onSaleStarted: (sale: Sale) => void;
  saleInProgress: boolean;
};

type Product = (ItemType | BundleTypeExtended) & { kind: "bundle" | "item" };

function Basket({ org, orgLabel, event, orgItems, reader, customer, onCustomerChange, code, onCodeChange, onNeedTill, onSaleStarted, saleInProgress }: BasketProps) {
  const api = useEposApi(org);
  const { selected, selectedTypes, included, pricingTier } = usePassSelectorState();
  const { toggleBundle, toggleItem, setPricingTier } = usePassSelectorActions();

  const [showCode, setShowCode] = useState(Boolean(code));
  const [codeDraft, setCodeDraft] = useState(code);
  const [quote, setQuote] = useState<{ key: string; quote: Quote } | null>(null);
  const [quoting, setQuoting] = useState(false);
  const [charging, setCharging] = useState(false);
  const [error, setError] = useState("");
  // Organisation items are simple toggles: no passes include them.
  const [orgSelected, setOrgSelected] = useState<string[]>([]);
  // The customer typing their own details on the till.
  const [askingCustomer, setAskingCustomer] = useState(false);

  const items = useMemo(() => event?.items || {}, [event?.items]);
  const bundles = useMemo(() => {
    const all = event?.bundles || [];
    const highlight = typeof event?.meta?.highlight_bundle_ksuid === "string" ? event.meta.highlight_bundle_ksuid : undefined;
    return highlight ? [...all.filter((b) => b.ksuid === highlight), ...all.filter((b) => b.ksuid !== highlight)] : all;
  }, [event?.bundles, event?.meta]);
  const orgItemsById = useMemo(() => Object.fromEntries(orgItems.map((item) => [item.ksuid, item])), [orgItems]);

  const products: Product[] = useMemo(
    () => [
      ...bundles.map((bundle) => ({ ...bundle, kind: "bundle" as const })),
      ...Object.values(items).map((item) => ({ ...item, kind: "item" as const })),
    ],
    [bundles, items],
  );
  const showStudentToggle = [...products, ...orgItems].some((product) => hasStudentPricing(product));

  const findEntity = useCallback(
    (ksuid: string, type: EposLineItem["entity_type"]) =>
      type === "BUNDLE" ? bundles.find((b) => b.ksuid === ksuid) : type === "ORG_ITEM" ? orgItemsById[ksuid] : items[ksuid],
    [bundles, items, orgItemsById],
  );

  const ticketLines: EposLineItem[] = useMemo(
    () => (event ? selected.map((ksuid, i) => ({ ksuid, entity_type: selectedTypes[i] === "bundle" ? "BUNDLE" : "ITEM" })) : []),
    [event, selected, selectedTypes],
  );
  const lineItems: EposLineItem[] = useMemo(
    () => [...ticketLines, ...orgSelected.map((ksuid) => ({ ksuid, entity_type: "ORG_ITEM" as const }))],
    [ticketLines, orgSelected],
  );
  // Only an event's tickets need the customer's name and email; organisation items alone don't.
  const makesTicket = ticketLines.length > 0;
  const basketLines = lineItems.map((line) => {
    const entity = findEntity(line.ksuid, line.entity_type);
    return {
      ...line,
      name: entity?.name ?? "Unknown",
      priceName: getPriceName(entity, pricingTier),
      amount: getPriceInCents(entity, pricingTier),
    };
  });
  const subtotal = basketLines.reduce((sum, line) => sum + line.amount, 0);
  const includedIds = useMemo(() => new Set(included.flat()), [included]);

  // Ask the server for the price whenever a code is on: it checks the code and is what gets charged.
  const quoteKey = JSON.stringify([lineItems, pricingTier, code]);
  useEffect(() => {
    if (!code || lineItems.length === 0) return;
    let cancelled = false;
    setQuoting(true);
    api<{ quote: Quote }>("/quote", {
      method: "POST",
      body: { event_ksuid: event?.ksuid, pricing_tier: pricingTier, coupon_code: code, line_items: lineItems },
    })
      .then((result) => !cancelled && setQuote({ key: quoteKey, quote: result.quote }))
      .catch((e) => !cancelled && setError(errorMessage(e, "Couldn't check the code.")))
      .finally(() => !cancelled && setQuoting(false));
    return () => {
      cancelled = true;
    };
    // quoteKey covers lineItems, pricingTier and code.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [api, quoteKey, event?.ksuid]);

  const currentQuote = code && quote?.key === quoteKey ? quote.quote : null;
  const total = currentQuote ? currentQuote.total : subtotal;
  const codeError = currentQuote?.discount_error ?? null;

  const applyCode = () => {
    setError("");
    onCodeChange(codeDraft.trim());
  };
  const removeCode = () => {
    onCodeChange("");
    setCodeDraft("");
    setShowCode(false);
  };

  // Answers from the till fill the fields; anything the customer skipped keeps what staff typed.
  const fillFromTill = useCallback(
    (details: CustomerDetails) => {
      onCustomerChange({
        name: details.name || customer.name,
        email: details.email || customer.email,
        phone: details.phone || customer.phone || "",
      });
      setAskingCustomer(false);
    },
    [customer, onCustomerChange],
  );

  const hasCustomerDetails = Boolean(customer.name.trim() || customer.email.trim() || customer.phone?.trim());

  const customerReady = makesTicket
    ? customer.name.trim().length > 0 && isValidEmail(customer.email)
    : !customer.email.trim() || isValidEmail(customer.email);
  const canCharge =
    lineItems.length > 0 && customerReady && !charging && !saleInProgress && !quoting && !codeError && (!code || Boolean(currentQuote));

  const charge = async () => {
    if (!reader) {
      onNeedTill();
      return;
    }
    setCharging(true);
    setError("");
    try {
      const { sale } = await api<{ sale: Sale }>("/sales", {
        method: "POST",
        body: {
          event_ksuid: event?.ksuid,
          pricing_tier: pricingTier,
          coupon_code: code || undefined,
          line_items: lineItems,
          reader_id: reader.id,
          customer: {
            name: customer.name.trim() || undefined,
            email: customer.email.trim() || undefined,
            phone: customer.phone?.trim() || undefined,
          },
        },
      });
      onSaleStarted({ ...sale, customer_email: customer.email.trim(), customer_name: customer.name.trim() });
    } catch (e) {
      setError(errorMessage(e, "Couldn't start the payment."));
    } finally {
      setCharging(false);
    }
  };

  return (
    <div className="grid min-h-0 flex-1 gap-4 p-4 lg:grid-cols-[1fr_400px]">
      {/* Products */}
      <div className="min-h-0 space-y-6">
        <div className="flex items-center justify-between gap-3">
          <h3 className="text-sm font-semibold uppercase tracking-widest text-slate-300">{event ? "Tickets" : "Shop"}</h3>
          {showStudentToggle ? (
            <div className="inline-flex rounded-full bg-uberdark-background p-1 text-sm font-semibold" role="group" aria-label="Pricing">
              {(["standard", "student"] as const).map((tier) => (
                <button
                  key={tier}
                  type="button"
                  aria-pressed={pricingTier === tier}
                  onClick={() => setPricingTier(tier)}
                  className={`rounded-full px-4 py-1.5 capitalize transition ${pricingTier === tier ? "bg-cerise-on-light text-white" : "text-slate-300"}`}
                >
                  {tier}
                </button>
              ))}
            </div>
          ) : null}
        </div>

        {products.length === 0 && orgItems.length === 0 ? (
          <p className="rounded-xl bg-uberdark-background p-6 text-center text-slate-300">
            {event ? "Nothing is on sale for this event yet." : `${orgLabel} has nothing on sale.`}
          </p>
        ) : null}

        {products.length > 0 ? (
          <div className="grid grid-cols-2 gap-3 md:grid-cols-3">
            {products.map((product) => {
              const isSelected = selected.includes(product.ksuid);
              const isIncluded = !isSelected && product.kind === "item" && includedIds.has(product.ksuid);
              const unavailable = product.status !== "live";
              // Bundle-only items can't be sold alone: they come with a pass.
              const passOnly = product.kind === "item" && !isSelected && !isSoldOnItsOwn(product as ItemType);
              return (
                <ProductButton
                  key={`${product.kind}-${product.ksuid}`}
                  name={product.name}
                  price={getPriceInCents(product, pricingTier)}
                  note={unavailable ? "Sold out" : isIncluded ? "In a pass" : passOnly ? "Pass only" : product.kind === "bundle" ? "Pass" : ""}
                  selected={isSelected}
                  included={isIncluded}
                  disabled={unavailable || passOnly || saleInProgress}
                  onClick={() =>
                    product.kind === "bundle" ? toggleBundle(product as BundleTypeExtended, items) : toggleItem(product as ItemType)
                  }
                />
              );
            })}
          </div>
        ) : null}

        {orgItems.length > 0 ? (
          <div>
            {event ? (
              <h3 className="mb-3 text-sm font-semibold uppercase tracking-widest text-slate-300">From {orgLabel}</h3>
            ) : null}
            <div className="grid grid-cols-2 gap-3 md:grid-cols-3">
              {orgItems.map((item) => {
                const isSelected = orgSelected.includes(item.ksuid);
                const unavailable = item.status !== "live";
                const notSoldAlone = !isSelected && !isSoldOnItsOwn(item);
                return (
                  <ProductButton
                    key={`org-${item.ksuid}`}
                    name={item.name}
                    price={getPriceInCents(item, pricingTier)}
                    note={unavailable ? "Sold out" : notSoldAlone ? "Not sold alone" : ""}
                    selected={isSelected}
                    disabled={unavailable || notSoldAlone || saleInProgress}
                    onClick={() =>
                      setOrgSelected((current) =>
                        current.includes(item.ksuid) ? current.filter((k) => k !== item.ksuid) : [...current, item.ksuid],
                      )
                    }
                  />
                );
              })}
            </div>
          </div>
        ) : null}
      </div>

      {/* Basket and customer */}
      <aside className="flex flex-col gap-4 rounded-2xl bg-dark-background p-4">
        <div>
          <h3 className="text-sm font-semibold uppercase tracking-widest text-slate-300">Basket</h3>
          {basketLines.length === 0 ? (
            <p className="mt-3 text-sm text-slate-400">Tap {event ? "tickets" : "items"} to add them.</p>
          ) : (
            <ul className="mt-3 divide-y divide-dark-outline">
              {basketLines.map((line) => (
                <li key={line.ksuid} className="flex justify-between gap-3 py-2 text-sm">
                  <span>
                    <span className="font-semibold text-primary-text-highlight">{line.name}</span>
                    {pricingTier === "student" ? <span className="ml-2 text-xs text-slate-400">{line.priceName}</span> : null}
                  </span>
                  <span>{formatPounds(line.amount)}</span>
                </li>
              ))}
            </ul>
          )}

          {currentQuote?.discount ? (
            <div className="flex justify-between border-t border-dark-outline pt-2 text-sm text-keppel-logo">
              <span>{currentQuote.discount.code}</span>
              <span>−{formatPounds(currentQuote.discount.amount)}</span>
            </div>
          ) : null}

          <div className="mt-2 flex items-end justify-between border-t border-dark-outline pt-3">
            <span className="text-sm text-slate-300">Total</span>
            <span className="text-3xl font-bold text-primary-text-highlight">{formatPounds(total)}</span>
          </div>

          {/* Discount codes are rare at the door, so keep this out of the way. */}
          <div className="mt-1 text-right">
            {!showCode ? (
              <button type="button" onClick={() => setShowCode(true)} className="text-xs text-slate-400 underline-offset-2 hover:underline">
                Code
              </button>
            ) : code ? (
              <span className="text-xs text-slate-400">
                {quoting ? "Checking…" : codeError ? <span className="text-red-300">{codeError}</span> : `Code ${code} applied`}
                <button type="button" onClick={removeCode} className="ml-2 underline">
                  remove
                </button>
              </span>
            ) : (
              <form
                className="flex justify-end gap-2"
                onSubmit={(e) => {
                  e.preventDefault();
                  applyCode();
                }}
              >
                <input
                  className="w-32 rounded-md border border-dark-outline bg-uberdark-background px-2 py-1 text-xs uppercase text-primary-text-highlight"
                  value={codeDraft}
                  onChange={(e) => setCodeDraft(e.target.value)}
                  placeholder="Code"
                  autoCapitalize="characters"
                  autoCorrect="off"
                  autoFocus
                />
                <button type="submit" disabled={!codeDraft.trim()} className="text-xs text-slate-300 underline disabled:opacity-40">
                  Apply
                </button>
                <button type="button" onClick={removeCode} className="text-xs text-slate-400">
                  ✕
                </button>
              </form>
            )}
          </div>
        </div>

        <div className="grid gap-2">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-1">
              <h3 className="text-sm font-semibold uppercase tracking-widest text-slate-300">Customer</h3>
              {/* Small to look at, but a full finger-sized target, and on the opposite side from Ask so they can't be confused. */}
              {hasCustomerDetails ? (
                <button
                  type="button"
                  onClick={() => onCustomerChange(emptyCustomer)}
                  disabled={saleInProgress || charging}
                  aria-label="Clear the customer's name, email and phone"
                  className="-my-3 ml-1 inline-flex min-h-11 min-w-11 items-center justify-center rounded-full px-2 text-xs font-semibold text-slate-400 underline-offset-2 hover:text-primary-text-highlight hover:underline disabled:opacity-40"
                >
                  Clear
                </button>
              ) : null}
            </div>
            <button
              type="button"
              onClick={() => (reader ? setAskingCustomer(true) : onNeedTill())}
              disabled={saleInProgress || charging}
              className="rounded-full border border-dark-outline bg-white/10 px-3 py-1 text-xs font-semibold text-primary-text-highlight hover:bg-white/20 disabled:opacity-40"
            >
              Ask customer on till
            </button>
          </div>
          <input
            className={inputClass}
            placeholder={makesTicket ? "Name on ticket" : "Name (optional)"}
            value={customer.name}
            onChange={(e) => onCustomerChange({ ...customer, name: e.target.value })}
            autoComplete="off"
          />
          <input
            className={inputClass}
            placeholder={makesTicket ? "Email (ticket is sent here)" : "Email for a receipt (optional)"}
            type="email"
            inputMode="email"
            value={customer.email}
            onChange={(e) => onCustomerChange({ ...customer, email: e.target.value })}
            autoCapitalize="none"
            autoComplete="off"
          />
          <input
            className={inputClass}
            placeholder="Phone (optional)"
            type="tel"
            inputMode="tel"
            value={customer.phone ?? ""}
            onChange={(e) => onCustomerChange({ ...customer, phone: e.target.value })}
            autoComplete="off"
          />
        </div>

        {error ? <p className="rounded-lg border border-red-300 bg-red-50 px-3 py-2 text-sm text-red-800">{error}</p> : null}

        <button
          type="button"
          onClick={() => void charge()}
          disabled={!canCharge}
          className="mt-auto rounded-xl bg-cerise-on-light py-4 text-xl font-bold text-white transition hover:bg-cerise-logo disabled:cursor-not-allowed disabled:opacity-40"
        >
          {charging ? "Sending to till…" : reader ? `Charge ${formatPounds(total)}` : "Choose a till"}
        </button>
      </aside>

      {askingCustomer && reader ? (
        <CustomerDetailsPrompt
          org={org}
          reader={reader}
          ticket={makesTicket}
          onFilled={fillFromTill}
          onClose={() => setAskingCustomer(false)}
        />
      ) : null}
    </div>
  );
}

type ProductButtonProps = {
  name: string;
  price: number;
  note: string;
  selected: boolean;
  included?: boolean;
  disabled: boolean;
  onClick: () => void;
};

function ProductButton({ name, price, note, selected, included = false, disabled, onClick }: ProductButtonProps) {
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onClick}
      className={`flex min-h-28 w-full flex-col justify-between rounded-xl border p-3 text-left transition active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-40 ${
        selected
          ? "border-cerise-logo bg-cerise-on-light text-white"
          : included
            ? "border-keppel-logo/60 bg-keppel-logo/10 text-primary-text"
            : "border-dark-outline bg-dark-highlight/40 text-primary-text hover:bg-dark-highlight"
      }`}
    >
      <span className="text-base font-semibold leading-tight">{name}</span>
      <span className="mt-2 flex items-end justify-between gap-2">
        <span className="text-xs opacity-80">{note}</span>
        <span className="text-lg font-bold">{formatPounds(price)}</span>
      </span>
    </button>
  );
}
