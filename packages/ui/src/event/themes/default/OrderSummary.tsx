import NextLink from "next/link";
import { TicketIcon } from "../../Icons";
import { formatPounds } from "../../lib/eventPricing";
import type { OrderSummaryProps } from "../../lib/orderSummary";

export default function OrderSummary({
  pathname,
  lineItems,
  subtotal,
  total,
  savings,
  estimate,
  discountCode,
  discountApplies,
  compact,
  purchaseButton,
}: OrderSummaryProps) {
  return (
    <section id="checkout" className={compact ? undefined : "p-6"}>
      <div
        className={
          compact ? "grid gap-4" : "grid gap-8 lg:grid-cols-[1.2fr_0.8fr]"
        }
      >
        <div>
          {compact ? null : (
            <p
              className="text-xs font-semibold uppercase tracking-[0.28em]"
              style={{ color: "var(--area-page-muted)" }}
            >
              Checkout
            </p>
          )}
          <h2
            className={
              compact
                ? "text-xl font-black tracking-tight"
                : "mt-2 text-3xl font-black tracking-tight"
            }
            style={{ color: "var(--area-page-text)" }}
          >
            Your order summary
          </h2>

          {lineItems.length > 0 ? (
            <div className={compact ? "mt-3 space-y-2" : "mt-6 space-y-3"}>
              {lineItems.map((item) => (
                <div
                  key={item.ksuid}
                  className={`flex items-start justify-between gap-4 ${compact ? "px-3 py-2" : "px-4 py-4"}`}
                  style={{
                    backgroundColor: "var(--area-card)",
                    color: "var(--area-card-text)",
                  }}
                >
                  <div>
                    <p
                      className="text-base font-semibold"
                      style={{ color: "var(--area-card-text)" }}
                    >
                      {item.name}
                    </p>
                    <p
                      className="mt-1 text-xs font-semibold uppercase tracking-[0.24em]"
                      style={{ color: "var(--area-card-muted)" }}
                    >
                      {item.entity_type === "BUNDLE" ? "Bundle" : "Item"}
                      {item.checkout_price_name !== "Default" &&
                        ` · ${item.checkout_price_name}`}
                    </p>
                    {!compact &&
                    item.entity_type === "BUNDLE" &&
                    item.count > 0 ? (
                      <p
                        className="mt-2 text-sm"
                        style={{ color: "var(--area-card-muted)" }}
                      >
                        Includes {item.count} ticket option
                        {item.count > 1 ? "s" : ""}
                      </p>
                    ) : null}
                  </div>
                  <p
                    className="text-lg font-black"
                    style={{ color: "var(--area-card-text)" }}
                  >
                    {item.price}
                  </p>
                </div>
              ))}
            </div>
          ) : (
            <div
              className={compact ? "mt-3 p-3 text-sm" : "mt-6 p-6 text-sm"}
              style={{
                backgroundColor: "var(--area-card)",
                color: "var(--area-card-muted)",
              }}
            >
              {compact
                ? "Select a pass or item to start your order."
                : "Select a pass or item above to start your order."}
            </div>
          )}
        </div>

        <div
          className={compact ? "p-4" : "p-6"}
          style={{
            backgroundColor: "var(--area-card)",
            color: "var(--area-card-text)",
          }}
        >
          {compact ? null : (
            <div className="flex items-center gap-3">
              <TicketIcon className="h-5 w-5" />
              <p className="text-xs font-semibold uppercase tracking-[0.28em]">
                Ready to buy
              </p>
            </div>
          )}

          <div className={compact ? "space-y-4" : "mt-8 space-y-4"}>
            <div className={compact ? undefined : "p-4"}>
              {discountApplies && estimate.kind === "saving" ? (
                <dl className="mb-4 space-y-1 border-b border-(--area-card-border) pb-4 text-sm">
                  <div className="flex justify-between">
                    <dt>Subtotal</dt>
                    <dd>{subtotal}</dd>
                  </div>
                  <div className="flex justify-between font-semibold text-emerald-600">
                    <dt>
                      Code {discountCode}
                      {estimate.partial ? (
                        <span className="font-normal"> (eligible items)</span>
                      ) : null}
                    </dt>
                    <dd>−{formatPounds(estimate.saving)}</dd>
                  </div>
                </dl>
              ) : null}
              <p className="text-sm">Total price</p>
              <p
                className={`mt-1 font-black ${compact ? "text-3xl" : "text-4xl"}`}
              >
                {total}
              </p>
              {savings > 0 ? (
                <p className="mt-2 text-sm font-semibold text-emerald-600">
                  This bundle saves {formatPounds(savings)}
                  {discountApplies ? " before discount" : ""}
                </p>
              ) : null}
              {discountCode ? (
                <p className="mt-2 text-sm">
                  {discountApplies ? null : estimate.kind === "restricted" ? (
                    <span className="font-semibold text-emerald-600">
                      Code {discountCode}
                      {estimate.percentOff
                        ? ` gives ${estimate.percentOff}% off`
                        : " applies to"}{" "}
                      eligible items at checkout.
                    </span>
                  ) : estimate.kind === "notEligible" ? (
                    <>
                      Code <span className="font-semibold">{discountCode}</span>{" "}
                      doesn&apos;t apply to the selected items.
                    </>
                  ) : estimate.kind === "minimum" ? (
                    <>
                      Code <span className="font-semibold">{discountCode}</span>{" "}
                      needs an order value of{" "}
                      {formatPounds(estimate.minimumAmount)} or more.
                    </>
                  ) : estimate.kind === "invalid" ? (
                    <>
                      Code <span className="font-semibold">{discountCode}</span>{" "}
                      isn&apos;t valid. You can enter a code at checkout.
                    </>
                  ) : (
                    <>
                      Code <span className="font-semibold">{discountCode}</span>{" "}
                      will be applied at checkout.
                    </>
                  )}
                  {/* Dropping ?code= clears it, so Stripe shows its own promo code box instead. */}
                  <NextLink
                    href={`${pathname}#checkout`}
                    className="mt-1 block w-fit cursor-pointer font-semibold underline underline-offset-4"
                    style={{ color: "var(--brand-primary-on-card)" }}
                  >
                    Use a different code
                  </NextLink>
                </p>
              ) : null}
            </div>
          </div>

          {purchaseButton({
            className: `${compact ? "mt-4 py-3" : "mt-8 py-4"} inline-flex w-full cursor-pointer items-center justify-center rounded-lg px-5 text-base font-semibold shadow-[0_16px_30px_rgba(0,0,0,0.22)] transition hover:scale-[1.01] disabled:cursor-not-allowed disabled:opacity-50`,
            style: {
              backgroundColor: "var(--brand-primary)",
              color: "var(--brand-primary-text)",
            },
          })}
        </div>
      </div>
    </section>
  );
}
