import type { Reader } from "../types/epos";

/** The header button showing this device's till. Opens the Tills dialog. */
export default function TillChip({ reader, loaded, onClick }: { reader: Reader | null; loaded: boolean; onClick: () => void }) {
  const name = reader ? reader.label || reader.serial_number || "Till" : "No till";
  const dot = reader?.status === "online" ? "bg-keppel-logo" : reader ? "bg-slate-400" : "bg-red-400";
  return (
    <button
      type="button"
      onClick={onClick}
      className="inline-flex max-w-[12rem] items-center gap-2 rounded-full border border-dark-outline bg-white/10 px-3 py-1.5 text-sm font-semibold text-primary-text-highlight hover:bg-white/20"
    >
      <span className={`h-2 w-2 shrink-0 rounded-full ${dot}`} />
      <span className="truncate">{loaded ? name : "Tills…"}</span>
    </button>
  );
}
