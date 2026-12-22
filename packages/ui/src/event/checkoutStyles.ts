export const cardStyle = { backgroundColor: "var(--area-card)", color: "var(--area-card-text)" };
export const primaryStyle = { backgroundColor: "var(--brand-primary)", color: "var(--brand-primary-text)" };
export const primaryButton =
  "inline-flex cursor-pointer items-center justify-center rounded-lg px-5 py-3 font-semibold shadow-sm transition hover:brightness-95 disabled:cursor-not-allowed disabled:opacity-50";
/** A checkout stage you can go to (the stages list above the checkout). */
export const stepLink = "cursor-pointer underline-offset-4 hover:underline";
export const textAction = "cursor-pointer text-sm font-semibold underline underline-offset-4 hover:opacity-75";
export const inputClassName =
  "mt-1 block w-full rounded-lg border border-[color-mix(in_srgb,var(--area-card-text)_35%,transparent)] bg-[color-mix(in_srgb,var(--area-card)_55%,var(--area-page))] px-3 py-2.5 text-base text-(--area-card-text) focus:outline-2 focus:outline-(--brand-primary)";

const pounds = new Intl.NumberFormat("en-GB", { style: "currency", currency: "GBP" });
export const money = (pence: number) => pounds.format(pence / 100);
export const ticketCount = (n: number) => (n === 1 ? "1 ticket" : n + " tickets");
