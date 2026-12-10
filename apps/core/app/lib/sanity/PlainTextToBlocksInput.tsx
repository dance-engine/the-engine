"use client";

import { useEffect } from "react";
import { set, type ObjectInputProps } from "sanity";

const randomKey = () => Math.random().toString(36).slice(2, 14);

/** Plain text as Portable Text: one paragraph per blank-line-separated block, keeping single line breaks. */
export function plainTextToBlocks(text: string) {
  return text
    .split(/\n\s*\n/)
    .map((paragraph) => paragraph.trim())
    .filter(Boolean)
    .map((paragraph) => ({
      _type: "block",
      _key: randomKey(),
      style: "normal",
      markDefs: [],
      children: [{ _type: "span", _key: randomKey(), text: paragraph, marks: [] }],
    }));
}

/**
 * An object input that turns the named fields from plain text into formatted text (blockContent) when they
 * still hold text saved before the field became formatted, so editors don't see an "invalid value" warning.
 * Sanity checks a field's value type before its own input renders, so this runs on the parent object.
 */
export function convertPlainTextFields(fieldNames: string[]) {
  return function PlainTextToBlocksInput(props: ObjectInputProps) {
    const { value, onChange, readOnly } = props;

    useEffect(() => {
      if (readOnly || !value) return;
      const fields = value as Record<string, unknown>;
      const patches = fieldNames.flatMap((name) => {
        const text = fields[name];
        return typeof text === "string" ? [set(plainTextToBlocks(text), [name])] : [];
      });
      if (patches.length > 0) onChange(patches);
    }, [value, onChange, readOnly]);

    return props.renderDefault(props);
  };
}
