import { stegaClean } from "next-sanity";
import { ImageTextLayout } from "../default/ImageTextSection";
import type { SectionProps } from "../types";
import { outlineButton, primaryButton, print } from "./styles";

// The default layout, with the image as a print. Beside the text it's tilted away from it; full width it's straight.
export default function ImageTextSection(props: SectionProps<"imageTextSection">) {
  const position = stegaClean(props.section.imagePosition);
  const stacked = props.compact || position === "above" || position === "below";
  const tilt = stacked ? "" : position === "right" ? "rotate-2" : "-rotate-2";
  return ImageTextLayout(props, { primary: primaryButton, secondary: outlineButton }, `${print} ${tilt}`);
}
