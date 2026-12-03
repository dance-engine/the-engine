import { ReactNode } from "react";

type ActionRowProps = {
  children: ReactNode;
  className?: string;
  layout?: "row" | "grid";
};

const ActionRow = ({ children, className = "", layout = "row" }: ActionRowProps) => {
  const layoutClassName = layout === "grid" ? "grid grid-cols-4 gap-2" : "flex flex-wrap gap-2 justify-end items-stretch";

  return (
    <div className={`${layoutClassName} ${className}`.trim()}>
      {children}
    </div>
  );
};

export default ActionRow;
