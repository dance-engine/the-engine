'use client'
import React, { useId, useState } from "react";
import { LuCheck, LuInfo } from "react-icons/lu";
import { CustomFieldProps } from "../../types/form";

type BookingMode = "hosted" | "listing" | "external_tickets";

// A small (i) that shows an explanation on hover, keyboard focus or tap.
export const InfoTip: React.FC<{ label: string; children: React.ReactNode }> = ({ label, children }) => {
  const [open, setOpen] = useState(false);
  const tipId = useId();

  return (
    <span className="relative inline-flex items-center">
      <button
        type="button"
        aria-label={label}
        aria-expanded={open}
        aria-describedby={open ? tipId : undefined}
        onClick={() => setOpen((isOpen) => !isOpen)}
        onMouseEnter={() => setOpen(true)}
        onMouseLeave={() => setOpen(false)}
        onFocus={() => setOpen(true)}
        onBlur={() => setOpen(false)}
        className="text-gray-400 hover:text-gray-600 focus:text-gray-600 focus:outline-none"
      >
        <LuInfo aria-hidden="true" className="size-4" />
      </button>
      {open && (
        <span
          id={tipId}
          role="tooltip"
          className="absolute left-0 top-full z-20 mt-1 w-72 max-w-[calc(100vw-2rem)] rounded-md bg-gray-800 px-3 py-2 text-sm font-normal text-white shadow-lg"
        >
          {children}
        </span>
      )}
    </span>
  );
};

type BookingModePickerProps = CustomFieldProps & {
  /** Set when the event can't be made external, e.g. because tickets have been sold. */
  lockedReason?: string;
};

const OPTIONS: { mode: BookingMode; label: string; info: React.ReactNode }[] = [
  {
    mode: "hosted",
    label: "Hosted",
    info: "Sell tickets through Dance Engine, with your own checkout, ticket emails and scanning.",
  },
  {
    mode: "external_tickets",
    label: "External Sales Platform",
    info: "Your site shows its own page for the event, and the buy button sends people to the platform selling the tickets, e.g. Fatsoma or Eventbrite.",
  },
  {
    mode: "listing",
    label: "Redirect to Event Site",
    info: "The event appears in your events list, but clicking it goes straight to the organiser's own site. There's no event page on your site, so you only need the basics: name, dates, image and link.",
  },
];

// One choice from three, so these are radio buttons underneath (one selected, arrow keys move between them),
// drawn as tick boxes. Hosted is ticked when nothing has been chosen.
const BookingModePicker: React.FC<BookingModePickerProps> = ({ name, value, onChange, error, lockedReason }) => {
  const selected = (value as BookingMode | undefined) || "hosted";

  return (
    <fieldset className="flex flex-col gap-2">
      <legend className="font-semibold mb-2">Tickets</legend>

      <div className="flex flex-wrap gap-x-6 gap-y-2">
        {OPTIONS.map(({ mode, label, info }) => {
          const id = `${name}-${mode}`;
          // With sales, an event can't move away from hosted (the API refuses too).
          const disabled = Boolean(lockedReason) && mode !== "hosted" && selected === "hosted";
          return (
            <div key={mode} className="flex items-center gap-2">
              <span className="relative inline-flex size-4 shrink-0">
                <input
                  id={id}
                  type="radio"
                  name={name}
                  value={mode}
                  checked={selected === mode}
                  disabled={disabled}
                  onChange={() => onChange(mode)}
                  className="peer size-4 appearance-none rounded-sm border border-gray-400 bg-white checked:border-dark-highlight checked:bg-dark-highlight focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-dark-highlight disabled:opacity-50"
                />
                <LuCheck aria-hidden="true" className="pointer-events-none absolute inset-0 m-auto hidden size-3 text-white peer-checked:block" strokeWidth={3} />
              </span>
              <label htmlFor={id} className={disabled ? "text-gray-400" : ""}>{label}</label>
              <InfoTip label={`About ${label}`}>{info}</InfoTip>
            </div>
          );
        })}
      </div>

      {lockedReason && selected === "hosted" && <p className="text-gray-500 text-sm">{lockedReason}</p>}
      {error && <p className="text-red-600 text-sm">{error}</p>}
    </fieldset>
  );
};

export default BookingModePicker;
