"use client";

import { cardStyle, inputClassName } from "./checkoutStyles";

export type BuyerDetails = { name: string; email: string; phone: string };

/** The buyer's name, email and phone: the event checkout and the shop checkout both ask for them before payment. */
export default function BuyerDetailsFields({
  value,
  onChange,
}: {
  value: BuyerDetails;
  onChange: (value: BuyerDetails) => void;
}) {
  return (
    <section className="space-y-4 min-w-0 rounded-xl p-4 sm:p-6" style={cardStyle}>
      <div>
        <h2 className="text-xl font-bold">Buyer details</h2>
        <p className="mt-1 text-sm">We’ll use these details to contact you about your order.</p>
      </div>
      <label className="block text-sm font-medium" htmlFor="buyer-name">
        Full name
        <input
          id="buyer-name"
          name="buyerName"
          autoComplete="name"
          required
          minLength={2}
          maxLength={255}
          value={value.name}
          className={inputClassName}
          onChange={(event) => onChange({ ...value, name: event.target.value })}
        />
      </label>
      <div className="grid gap-4 sm:grid-cols-2">
        <label className="block text-sm font-medium" htmlFor="buyer-email">
          Email address
          <input
            id="buyer-email"
            name="buyerEmail"
            type="email"
            autoComplete="email"
            required
            maxLength={255}
            value={value.email}
            className={inputClassName}
            onChange={(event) => onChange({ ...value, email: event.target.value })}
          />
        </label>
        <label className="block text-sm font-medium" htmlFor="buyer-phone">
          Phone number
          <input
            id="buyer-phone"
            name="buyerPhone"
            type="tel"
            autoComplete="tel"
            required
            maxLength={32}
            value={value.phone}
            className={inputClassName}
            onChange={(event) => onChange({ ...value, phone: event.target.value })}
          />
        </label>
      </div>
    </section>
  );
}
