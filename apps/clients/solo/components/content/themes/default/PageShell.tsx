import type { PageShellProps } from "../types";
import { pageArea, areaText } from "./styles";

// The page: the org's page colour (white by default), with text to match (see the colour areas in ./styles).
export default function PageShell({ children }: PageShellProps) {
  return <main className={`bg-(--section-bg,var(--org-custom-background-light,var(--color-white))) ${pageArea} ${areaText}`}>{children}</main>;
}
