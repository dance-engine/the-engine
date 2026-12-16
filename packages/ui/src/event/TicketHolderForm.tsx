"use client";

export type TicketHolderDetails = {
  name: string;
  email: string;
};

const inputClassName =
  "mt-1 block w-full rounded-md border border-(--area-card-border) bg-(--area-card) px-3 py-2 text-base text-(--area-card-text) shadow-sm focus:border-(--brand-primary) focus:outline-none focus:ring-2 focus:ring-(--brand-primary)";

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
    <div className="space-y-3">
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
