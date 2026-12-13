"use client";

import type { BundleTypeExtended, ItemType } from "@dance-engine/schemas/bundle";
import type { EventModelType } from "@dance-engine/schemas/events";
import type { OrganisationType } from "@dance-engine/schemas/organisation";
import {
  PassSelectorProvider,
  usePassSelectorActions,
  usePassSelectorState,
} from "@dance-engine/ui/PassSelectorContext";
import { getPriceInCents, getPriceName, hasStudentPricing } from "@dance-engine/ui/event/lib/eventPricing";
import { useCallback, useEffect, useMemo, useState } from "react";
import { errorMessage, useEposApi } from "../lib/eposApi";
import { formatPounds, isValidEmail } from "../lib/format";
import { getSavedSale, saveSale } from "../lib/storage";
import type { EposCustomer, EposLineItem, Quote, Reader, Sale } from "../types/epos";
import PaymentOverlay from "./PaymentOverlay";
import TopActionBar from "./TopActionBar";

type TillScreenProps = {
  org: string;
  orgLabel: string;
  event: EventModelType;
  /** This device's till, chosen from the header. */
  reader: Reader | null;
  onNeedTill: () => void;
  onBack: () => void;
};

const emptyCustomer: EposCustomer = { name: "", email: "", phone: "" };

const inputClass =
  "w-full rounded-lg border border-dark-outline bg-uberdark-background px-3 py-2.5 text-base text-primary-text-highlight placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-cerise-logo";

export default function TillScreen({ org, orgLabel, event, reader, onNeedTill, onBack }: TillScreenProps) {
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
      <TopActionBar title={event.name} subtitle={orgLabel} onBack={onBack} />

      <PassSelectorProvider key={basketKey} event={event} org={pseudoOrg}>
        <Basket
          org={org}
          event={event}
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
  event: EventModelType;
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

function Basket({ org, event, reader, customer, onCustomerChange, code, onCodeChange, onNeedTill, onSaleStarted, saleInProgress }: BasketProps) {
  const api = useEposApi(org);
  const { selected, selectedTypes, included, pricingTier } = usePassSelectorState();
  const { toggleBundle, toggleItem, setPricingTier } = usePassSelectorActions();

  const [showCode, setShowCode] = useState(Boolean(code));
  const [codeDraft, setCodeDraft] = useState(code);
  const [quote, setQuote] = useState<{ key: string; quote: Quote } | null>(null);
  const [quoting, setQuoting] = useState(false);
  const [charging, setCharging] = useState(false);
  const [error, setError] = useState("");

  const items = useMemo(() => event.items || {}, [event.items]);
  const bundles = useMemo(() => {
    const all = event.bundles || [];
    const highlight = typeof event.meta?.highlight_bundle_ksuid === "string" ? event.meta.highlight_bundle_ksuid : undefined;
    return highlight ? [...all.filter((b) => b.ksuid === highlight), ...all.filter((b) => b.ksuid !== highlight)] : all;
  }, [event.bundles, event.meta]);

  const products: Product[] = useMemo(
    () => [
      ...bundles.map((bundle) => ({ ...bundle, kind: "bundle" as const })),
      ...Object.values(items).map((item) => ({ ...item, kind: "item" as const })),
    ],
    [bundles, items],
  );
  const showStudentToggle = products.some((product) => hasStudentPricing(product));

  const findEntity = useCallback(
    (ksuid: string, type: string) => (type === "bundle" ? bundles.find((b) => b.ksuid === ksuid) : items[ksuid]),
    [bundles, items],
  );

  const lineItems: EposLineItem[] = useMemo(
    () => selected.map((ksuid, i) => ({ ksuid, entity_type: selectedTypes[i] === "bundle" ? "BUNDLE" : "ITEM" })),
    [selected, selectedTypes],
  );
  const basketLines = lineItems.map((line) => {
    const entity = findEntity(line.ksuid, line.entity_type === "BUNDLE" ? "bundle" : "item");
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
      body: { event_ksuid: event.ksuid, pricing_tier: pricingTier, coupon_code: code, line_items: lineItems },
    })
      .then((result) => !cancelled && setQuote({ key: quoteKey, quote: result.quote }))
      .catch((e) => !cancelled && setError(errorMessage(e, "Couldn't check the code.")))
      .finally(() => !cancelled && setQuoting(false));
    return () => {
      cancelled = true;
    };
    // quoteKey covers lineItems, pricingTier and code.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [api, quoteKey, event.ksuid]);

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

  const customerReady = customer.name.trim().length > 0 && isValidEmail(customer.email);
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
          event_ksuid: event.ksuid,
          pricing_tier: pricingTier,
          coupon_code: code || undefined,
          line_items: lineItems,
          reader_id: reader.id,
          customer: {
            name: customer.name.trim(),
            email: customer.email.trim(),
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
      <div className="min-h-0">
        <div className="mb-3 flex items-center justify-between gap-3">
          <h3 className="text-sm font-semibold uppercase tracking-widest text-slate-300">Tickets</h3>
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

        {products.length === 0 ? (
          <p className="rounded-xl bg-uberdark-background p-6 text-center text-slate-300">Nothing is on sale for this event yet.</p>
        ) : null}

        <div className="grid grid-cols-2 gap-3 md:grid-cols-3">
          {products.map((product) => {
            const isSelected = selected.includes(product.ksuid);
            const isIncluded = !isSelected && product.kind === "item" && includedIds.has(product.ksuid);
            const unavailable = product.status !== "live";
            const price = getPriceInCents(product, pricingTier);
            return (
              <button
                key={`${product.kind}-${product.ksuid}`}
                type="button"
                disabled={unavailable || saleInProgress}
                onClick={() =>
                  product.kind === "bundle"
                    ? toggleBundle(product as BundleTypeExtended, items)
                    : toggleItem(product as ItemType)
                }
                className={`flex min-h-28 flex-col justify-between rounded-xl border p-3 text-left transition active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-40 ${
                  isSelected
                    ? "border-cerise-logo bg-cerise-on-light text-white"
                    : isIncluded
                      ? "border-keppel-logo/60 bg-keppel-logo/10 text-primary-text"
                      : "border-dark-outline bg-dark-highlight/40 text-primary-text hover:bg-dark-highlight"
                }`}
              >
                <span className="text-base font-semibold leading-tight">{product.name}</span>
                <span className="mt-2 flex items-end justify-between gap-2">
                  <span className="text-xs opacity-80">
                    {unavailable ? "Sold out" : isIncluded ? "In a pass" : product.kind === "bundle" ? "Pass" : ""}
                  </span>
                  <span className="text-lg font-bold">{formatPounds(price)}</span>
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Basket and customer */}
      <aside className="flex flex-col gap-4 rounded-2xl bg-dark-background p-4">
        <div>
          <h3 className="text-sm font-semibold uppercase tracking-widest text-slate-300">Basket</h3>
          {basketLines.length === 0 ? (
            <p className="mt-3 text-sm text-slate-400">Tap tickets to add them.</p>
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
          <h3 className="text-sm font-semibold uppercase tracking-widest text-slate-300">Customer</h3>
          <input
            className={inputClass}
            placeholder="Name on ticket"
            value={customer.name}
            onChange={(e) => onCustomerChange({ ...customer, name: e.target.value })}
            autoComplete="off"
          />
          <input
            className={inputClass}
            placeholder="Email (ticket is sent here)"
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
    </div>
  );
}
