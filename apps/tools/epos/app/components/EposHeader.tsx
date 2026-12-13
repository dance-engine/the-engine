import Image from "next/image";
import type { ReactNode } from "react";

export default function EposHeader({ tillAction, authAction }: { tillAction?: ReactNode; authAction?: ReactNode }) {
  return (
    <section className="flex justify-center bg-dark-background px-4 py-3 shadow-sm">
      <div className="flex w-full items-center justify-between gap-3 font-semibold text-primary-text-highlight">
        <div className="flex items-center gap-3 text-2xl">
          <Image src="/dance-engine-sq.png" alt="" width={32} height={32} />
          EPOS
        </div>
        <div className="flex shrink-0 items-center gap-2">
          {tillAction}
          {authAction}
        </div>
      </div>
    </section>
  );
}
