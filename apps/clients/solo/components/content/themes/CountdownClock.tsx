"use client";

import { useEffect, useState } from "react";

type Props = {
  /** The moment it reaches zero, as an ISO date-time (Sanity's datetime). */
  to: string;
  showSeconds?: boolean;
  /** Shown in place of the numbers once the time has passed. Left empty, the numbers stay at zero. */
  finishedText?: string;
  /** Classes for the row of units. */
  className?: string;
  /** Classes for each unit's box (number above its name). */
  unitClassName?: string;
  /** Classes for the numbers. */
  numberClassName?: string;
  /** Classes for the unit names ("Days", "Hours" ...). */
  labelClassName?: string;
  /** Classes for the finished text. */
  finishedClassName?: string;
};

type Remaining = { days: number; hours: number; minutes: number; seconds: number; done: boolean };

function remaining(target: number, now: number): Remaining {
  const total = Math.max(0, Math.floor((target - now) / 1000));
  return {
    days: Math.floor(total / 86400),
    hours: Math.floor((total % 86400) / 3600),
    minutes: Math.floor((total % 3600) / 60),
    seconds: total % 60,
    done: total === 0,
  };
}

/**
 * A ticking countdown in days, hours, minutes and (optionally) seconds. Theme-independent: each theme passes its own
 * classes. The server renders the time left as of the render (which may be a cached page), so the numbers are marked
 * suppressHydrationWarning and corrected on the first tick in the browser.
 */
export default function CountdownClock({
  to,
  showSeconds = true,
  finishedText,
  className = "",
  unitClassName = "",
  numberClassName = "",
  labelClassName = "",
  finishedClassName = "",
}: Props) {
  const target = new Date(to).getTime();
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    if (Number.isNaN(target)) return;
    setNow(Date.now());
    const timer = window.setInterval(() => {
      const current = Date.now();
      setNow(current);
      if (current >= target) window.clearInterval(timer);
    }, 1000);
    return () => window.clearInterval(timer);
  }, [target]);

  if (Number.isNaN(target)) return null;

  const left = remaining(target, now);
  if (left.done && finishedText?.trim()) {
    return <p className={finishedClassName}>{finishedText}</p>;
  }

  const units: Array<[string, number]> = [
    ["Days", left.days],
    ["Hours", left.hours],
    ["Minutes", left.minutes],
    ...(showSeconds ? [["Seconds", left.seconds] as [string, number]] : []),
  ];

  return (
    // role="timer" without aria-live: screen readers read it when reached, rather than announcing every second.
    <div role="timer" className={className}>
      {units.map(([label, value], index) => (
        <div key={label} className={unitClassName}>
          {/* Days can run past two digits; the rest are always padded to two. */}
          <span suppressHydrationWarning className={`tabular-nums ${numberClassName}`}>
            {index === 0 ? value : String(value).padStart(2, "0")}
          </span>
          <span className={labelClassName}>{value === 1 ? label.slice(0, -1) : label}</span>
        </div>
      ))}
    </div>
  );
}
