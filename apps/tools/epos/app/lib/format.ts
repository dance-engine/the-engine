export const formatPounds = (pence: number) => `£${(pence / 100).toFixed(2)}`;

export const formatOrgLabel = (org: string): string =>
  org === "*"
    ? "All Organisations"
    : org
        .split("-")
        .filter(Boolean)
        .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
        .join(" ");

export const formatEventDate = (value: string | null | undefined): string => {
  if (!value) return "Date TBC";
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime())
    ? "Date TBC"
    : parsed.toLocaleString("en-GB", { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
};

/** Same roles the EPOS API accepts: epos on the organisation, or super admin. */
export const includesEposPermission = (roles: string[] | undefined): boolean =>
  Array.isArray(roles) && (roles.includes("epos") || roles.includes("superadmin") || roles.includes("*"));

export const isValidEmail = (value: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim());
