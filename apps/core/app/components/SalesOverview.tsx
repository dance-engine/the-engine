'use client'

import { useState } from "react";
import Link from "next/link";
import { format, parseISO } from "date-fns";
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import useClerkSWR from "@dance-engine/utils/clerkSWR";
import { useOrgContext } from "@dance-engine/utils/OrgContext";
import Spinner from "@dance-engine/ui/general/Spinner";

type SalesResponse = {
  from: string;
  to: string;
  total_tickets: number;
  days: { date: string; tickets: number }[];
  events: { ksuid: string; name: string; tickets: number }[];
};

const PERIODS = [7, 30, 90] as const;
type Period = (typeof PERIODS)[number];

const dayLabel = (date: string) => format(parseISO(date), "d MMM");

const SalesTooltip = ({ active, payload }: { active?: boolean; payload?: { payload: { date: string; tickets: number } }[] }) => {
  const day = active ? payload?.[0]?.payload : undefined;
  if (!day) return null;
  return (
    <div className="rounded-md border border-gray-200 bg-white px-3 py-2 text-sm shadow-sm dark:border-white/10 dark:bg-dark-background">
      <p className="text-gray-500 dark:text-dark-secondary">{format(parseISO(day.date), "EEE d MMM yyyy")}</p>
      <p className="font-semibold text-gray-900 dark:text-white">{day.tickets} {day.tickets === 1 ? "ticket" : "tickets"}</p>
    </div>
  );
};

const SalesOverview = () => {
  const { activeOrg } = useOrgContext();
  const [days, setDays] = useState<Period>(30);

  const { data, error, isLoading } = useClerkSWR(
    activeOrg ? `${process.env.NEXT_PUBLIC_DANCE_ENGINE_API}/${activeOrg}/sales?days=${days}` : null,
    { suspense: false, keepPreviousData: true },
  );
  const sales = data as SalesResponse | undefined;

  return (
    <section className="relative mt-6 w-full rounded-xl shadow-contained">
      <div className="rounded-lg bg-white p-4 sm:p-6 dark:bg-dark-background">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h2 className="text-lg font-semibold text-gray-900 dark:text-white">Ticket sales</h2>
        <div role="group" aria-label="Period" className="inline-flex rounded-md shadow-xs">
          {PERIODS.map((period, i) => (
            <button
              key={period}
              type="button"
              aria-pressed={days === period}
              onClick={() => setDays(period)}
              className={`px-3 py-1.5 text-sm font-medium ring-1 ring-inset ring-gray-300 dark:ring-white/20 ${i === 0 ? "rounded-l-md" : ""} ${i === PERIODS.length - 1 ? "rounded-r-md" : "-ml-px"} ${days === period
                ? "bg-dark-background text-white dark:bg-dark-highlight"
                : "bg-white text-gray-700 hover:bg-gray-50 dark:bg-transparent dark:text-dark-secondary dark:hover:bg-white/5"}`}
            >
              {period} days
            </button>
          ))}
        </div>
      </div>

      {error ? (
        <p className="mt-6 text-sm text-gray-700 dark:text-dark-secondary">Couldn&apos;t load sales. Try again later.</p>
      ) : !sales ? (
        <div className="flex h-72 items-center justify-center">{isLoading ? <Spinner className="size-8" /> : null}</div>
      ) : (
        <>
          <div className="mt-4">
            <p className="text-4xl font-semibold text-gray-900 dark:text-white">{sales.total_tickets.toLocaleString()}</p>
            <p className="text-sm text-gray-500 dark:text-dark-secondary">
              tickets sold, {dayLabel(sales.from)} to {dayLabel(sales.to)}
            </p>
          </div>

          <div className="mt-6 h-60 w-full text-gray-500 dark:text-dark-secondary [--bar:var(--color-keppel-on-light)] dark:[--bar:var(--color-keppel-on-dark)]">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={sales.days} margin={{ top: 4, right: 0, bottom: 0, left: -24 }} barCategoryGap={days === 90 ? 1 : "20%"}>
                <CartesianGrid vertical={false} stroke="currentColor" strokeOpacity={0.15} />
                <XAxis
                  dataKey="date"
                  tickFormatter={dayLabel}
                  tick={{ fill: "currentColor", fontSize: 12 }}
                  tickLine={false}
                  axisLine={false}
                  minTickGap={24}
                />
                <YAxis allowDecimals={false} tick={{ fill: "currentColor", fontSize: 12 }} tickLine={false} axisLine={false} />
                <Tooltip content={<SalesTooltip />} cursor={{ fill: "currentColor", fillOpacity: 0.08 }} />
                <Bar dataKey="tickets" fill="var(--bar)" radius={[4, 4, 0, 0]} maxBarSize={32} isAnimationActive={false} />
              </BarChart>
            </ResponsiveContainer>
          </div>

          <table className="sr-only">
            <caption>Tickets sold per day</caption>
            <thead><tr><th scope="col">Date</th><th scope="col">Tickets</th></tr></thead>
            <tbody>
              {sales.days.map(day => <tr key={day.date}><td>{day.date}</td><td>{day.tickets}</td></tr>)}
            </tbody>
          </table>

          {sales.events.length > 0 ? (
            <ul className="mt-6 divide-y divide-gray-100 text-sm dark:divide-white/10">
              {sales.events.slice(0, 5).map(event => (
                <li key={event.ksuid} className="flex justify-between gap-4 py-2">
                  <Link href={`/events/${event.ksuid}`} className="truncate text-gray-700 hover:underline dark:text-dark-secondary">{event.name}</Link>
                  <span className="font-medium tabular-nums text-gray-900 dark:text-white">{event.tickets}</span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-6 text-sm text-gray-700 dark:text-dark-secondary">No tickets sold in this period.</p>
          )}
        </>
      )}
      </div>
    </section>
  );
};

export default SalesOverview;
