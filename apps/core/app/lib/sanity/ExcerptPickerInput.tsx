"use client";

import { Box, Button, Card, Flex, Stack, Text } from "@sanity/ui";
import { blockText, findExcerptRanges, type ExcerptTextBlock } from "@dance-engine/utils/testimonial-excerpt";
import { useEffect, useRef, useState } from "react";
import { set, unset, useFormValue, type StringInputProps } from "sanity";

/**
 * The testimonial's "Highlighted excerpt" field. Shows the full testimonial with the current excerpt
 * highlighted (using the same matching as the website), and lets editors pick the excerpt by selecting
 * text in it (within a paragraph or across several) and pressing "Highlight selection", so it always matches.
 * The plain text box stays underneath for small edits.
 */
export function ExcerptPickerInput(props: StringInputProps) {
  const { onChange, readOnly, value } = props;
  const quote = useFormValue(["quote"]) as ExcerptTextBlock[] | undefined;
  const paragraphs = (quote || []).filter((block) => block._type === "block").map(blockText).filter((text) => text.trim());
  const previewRef = useRef<HTMLDivElement>(null);
  const [selection, setSelection] = useState<{ text: string } | null>(null);

  // Keep track of text selected inside the preview (and only there).
  useEffect(() => {
    const update = () => {
      const current = window.getSelection();
      const preview = previewRef.current;
      if (!current || current.isCollapsed || !preview) return setSelection(null);
      if (!preview.contains(current.anchorNode) || !preview.contains(current.focusNode)) return setSelection(null);

      // Line and paragraph breaks become single spaces; the match treats them all the same.
      const text = current.toString().replace(/\s+/g, " ").trim();
      setSelection(text ? { text } : null);
    };
    document.addEventListener("selectionchange", update);
    return () => document.removeEventListener("selectionchange", update);
  }, []);

  // Where the excerpt is, as the website finds it: one range per paragraph it touches (more with "…").
  const ranges = findExcerptRanges(paragraphs, value) || [];
  const found = ranges.length > 0;

  const useSelection = () => {
    if (!selection) return;
    onChange(set(selection.text));
    window.getSelection()?.removeAllRanges();
  };

  return (
    <Stack space={3}>
      {paragraphs.length === 0 ? (
        <Card padding={3} radius={2} tone="transparent" border>
          <Text muted size={1}>
            Add the full testimonial above, then select the part to highlight here.
          </Text>
        </Card>
      ) : (
        <>
          <Card padding={3} radius={2} border tone="transparent">
            <Stack space={3} ref={previewRef} style={{ userSelect: "text", cursor: "text" }}>
              {paragraphs.map((text, index) => {
                const paragraphRanges = ranges.filter((range) => range.paragraph === index);
                let shown = 0;
                return (
                  <Text key={index} size={1} data-paragraph style={{ lineHeight: 1.6 }}>
                    {paragraphRanges.flatMap((range, part) => {
                      const before = text.slice(shown, range.start);
                      shown = range.end;
                      return [
                        before,
                        <mark key={part} style={{ background: "var(--card-badge-caution-bg-color, #fde68a)", color: "inherit", borderRadius: 2, padding: "0 1px" }}>
                          {text.slice(range.start, range.end)}
                        </mark>,
                      ];
                    })}
                    {text.slice(shown)}
                  </Text>
                );
              })}
            </Stack>
          </Card>
          <Flex align="center" gap={3} wrap="wrap">
            <Button
              text="Highlight selection"
              tone="primary"
              mode={selection ? "default" : "ghost"}
              disabled={readOnly || !selection}
              // Keep the text selection when the button is pressed.
              onMouseDown={(event) => event.preventDefault()}
              onClick={useSelection}
            />
            <Box flex={1}>
              <Text muted size={1}>
                {selection
                  ? `“${selection.text.length > 60 ? `${selection.text.slice(0, 60)}…` : selection.text}”`
                  : value && !found
                    ? "⚠ This excerpt's words aren't in the full testimonial (punctuation and “…” for left-out words are fine), so the website shows it separately. Select the text above to pick it again."
                    : "Select text in the testimonial above, then press Highlight selection."}
              </Text>
            </Box>
          </Flex>
        </>
      )}
      {props.renderDefault(props)}
    </Stack>
  );
}
