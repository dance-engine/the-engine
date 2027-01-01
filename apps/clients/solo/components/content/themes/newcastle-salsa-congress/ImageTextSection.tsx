import { ImageTextLayout } from "../default/ImageTextSection";
import type { SectionProps } from "../types";
import { outlineButton, primaryButton } from "./styles";

/** The default layout, with this theme's buttons and a faint light edge round the image. */
export default function ImageTextSection(props: SectionProps<"imageTextSection">) {
  return ImageTextLayout(props, { primary: primaryButton, secondary: outlineButton }, "overflow-hidden rounded-2xl ring-1 ring-white/15 shadow-[0_24px_60px_-20px_#000]");
}
