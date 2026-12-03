'use client'

import type { ReactNode } from "react";

interface BuilderCardProps {
  title: string;
  description?: string;
  children: ReactNode;
  className?: string;
  footer?: ReactNode;
}

const BuilderCard = ({
  title,
  description,
  children,
  className = "",
  footer,
}: BuilderCardProps) => {
  return (
    <section className={`rounded-xl border border-gray-200 dark:border-slate-700 bg-white dark:bg-dark-background p-6 shadow-sm ${className}`.trim()}>
      <div>
        <h2 className="text-lg font-semibold text-gray-900 dark:text-white">{title}</h2>
        {description ? <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">{description}</p> : null}
      </div>
      <div className="mt-4">{children}</div>
      {footer ? <div className="mt-4 border-t border-gray-200 dark:border-slate-700 pt-4">{footer}</div> : null}
    </section>
  );
};

export default BuilderCard;
