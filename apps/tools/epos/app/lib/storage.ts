/**
 * Things a till remembers across reloads: which till (card reader) this device uses for each
 * organisation, and a sale that was in progress so a refresh doesn't lose track of a payment.
 */

const readerKey = (org: string) => `epos:reader:${org}`;
const saleKey = (org: string) => `epos:sale:${org}`;
const LAST_PLACE_KEY = "epos:last";

const read = <T,>(key: string): T | null => {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
};

const write = (key: string, value: unknown) => {
  if (typeof window === "undefined") return;
  if (value === null || value === undefined) {
    window.localStorage.removeItem(key);
  } else {
    window.localStorage.setItem(key, JSON.stringify(value));
  }
};

export const getSavedReader = (org: string) => read<string>(readerKey(org));
export const saveReader = (org: string, readerId: string | null) => write(readerKey(org), readerId);

export const getSavedSale = <T,>(org: string) => read<T>(saleKey(org));
export const saveSale = (org: string, sale: unknown) => write(saleKey(org), sale);

export type LastPlace = { org: string; event?: string };
export const getLastPlace = () => read<LastPlace>(LAST_PLACE_KEY);
export const saveLastPlace = (place: LastPlace | null) => write(LAST_PLACE_KEY, place);
