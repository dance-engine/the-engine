"use client";

import { Box, Button, Card, Flex, Stack, Text } from "@sanity/ui";
import { blockText, findExcerptRange, type ExcerptTextBlock } from "@dance-engine/utils/testimonial-excerpt";
import { useEffect, useRef, useState } from "react";
import { set, unset, useFormValue, type StringInputProps } from "sanity";

/**
 * The testimonial's "Highlighted excerpt" field. Shows the full testimonial with the current excerpt
 * highlighted (using the same matching as the website), and lets editors pick the excerpt by selecting
 * text in it and pressing "Highlight selection", so it always matches word for word.
 * The plain text box stays underneath for small edits.
 */
export function ExcerptPickerInput(props: StringInputProps) {
  const { onChange, readOnly, value } = props;
  const quote = useFormValue(["quote"]) as ExcerptTextBlock[] | undefined;
  const paragraphs = (quote || []).filter((block) => block._type === "block").map(blockText).filter((text) => text.trim());
  const previewRef = useRef<HTMLDivElement>(null);
  const [selection, setSelection] = useState<{ text: string; spansParagraphs: boolean } | null>(null);

  // Keep track of text selected inside the preview (and only there).
  useEffect(() => {
    const update = () => {
      const current = window.getSelection();
      const preview = previewRef.current;
      if (!current || current.isCollapsed || !preview) return setSelection(null);
      if (!preview.contains(current.anchorNode) || !preview.contains(current.focusNode)) return setSelection(null);

      const text = current.toString().replace(/\s+/g, " ").trim();
      const paragraphOf = (node: Node | null) => (node instanceof Element ? node : node?.parentElement)?.closest("[data-paragraph]");
      setSelection(text ? { text, spansParagraphs: paragraphOf(current.anchorNode) !== paragraphOf(current.focusNode) } : null);
    };
    document.addEventListener("selectionchange", update);
    return () => document.removeEventListener("selectionchange", update);
  }, []);

  const ranges = paragraphs.map((text) => findExcerptRange(text, value));
  const found = ranges.some(Boolean);
  // Highlight only the first match, as the website does.
  const firstMatch = ranges.findIndex(Boolean);

  const useSelection = () => {
    if (!selection || selection.spansParagraphs) return;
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
                const range = index === firstMatch ? ranges[index] : null;
                return (
                  <Text key={index} size={1} data-paragraph style={{ lineHeight: 1.6 }}>
                    {range ? (
                      <>
                        {text.slice(0, range.start)}
                        <mark style={{ background: "var(--card-badge-caution-bg-color, #fde68a)", color: "inherit", borderRadius: 2, padding: "0 1px" }}>
                          {text.slice(range.start, range.end)}
                        </mark>
                        {text.slice(range.end)}
                      </>
                    ) : text}
                  </Text>
                );
              })}
            </Stack>
          </Card>
          <Flex align="center" gap={3} wrap="wrap">
            <Button
              text="Highlight selection"
              tone="primary"
              mode={selection && !selection.spansParagraphs ? "default" : "ghost"}
              disabled={readOnly || !selection || selection.spansParagraphs}
              // Keep the text selection when the button is pressed.
              onMouseDown={(event) => event.preventDefault()}
              onClick={useSelection}
            />
            <Box flex={1}>
              <Text muted size={1}>
                {selection?.spansParagraphs
                  ? "Select text within one paragraph."
                  : selection
                    ? `“${selection.text.length > 60 ? `${selection.text.slice(0, 60)}…` : selection.text}”`
                    : value && !found
                      ? "⚠ This excerpt isn't in the full testimonial word for word, so the website shows it separately. Select the text above to pick it again."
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
