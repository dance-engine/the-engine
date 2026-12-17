"use client";

export type TicketHolderDetails = {
  name: string;
  email: string;
};

import { inputClassName } from "./checkoutStyles";

export default function TicketHolderForm({
  id,
  value,
  onChange,
}: {
  id: string;
  value: TicketHolderDetails;
  onChange: (value: TicketHolderDetails) => void;
}) {
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      <label className="block text-sm font-medium" htmlFor={`${id}-name`}>
        Ticket holder name
        <input
          id={`${id}-name`}
          autoComplete="off"
          required
          minLength={2}
          maxLength={255}
          value={value.name}
          onChange={(event) => onChange({ ...value, name: event.target.value })}
          className={inputClassName}
        />
      </label>
      <label className="block text-sm font-medium" htmlFor={`${id}-email`}>
        Ticket holder email
        <input
          id={`${id}-email`}
          type="email"
          autoComplete="off"
          required
          maxLength={255}
          value={value.email}
          onChange={(event) => onChange({ ...value, email: event.target.value })}
          className={inputClassName}
        />
      </label>
    </div>
  );
}
