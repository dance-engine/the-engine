"use client";

import { HelpCircleIcon } from "@sanity/icons";
import { Box, Card, Flex, Switch, Text, Tooltip } from "@sanity/ui";
import { set, type BooleanInputProps } from "sanity";

/** A small (?) icon that shows `text` on hover or keyboard focus. */
export function HelpTooltip({ text }: { text: string }) {
  return (
    <Tooltip
      content={
        <Box padding={2} style={{ maxWidth: 280 }}>
          <Text size={1}>{text}</Text>
        </Box>
      }
      placement="top"
      portal
    >
      {/* Not a <Text>: Sanity UI trims text line height, which pulls an icon inside it off centre in the row. */}
      <Box
        as="span"
        tabIndex={0}
        aria-label={text}
        style={{ display: "inline-flex", fontSize: 19, lineHeight: 0, color: "var(--card-muted-fg-color)", cursor: "help" }}
      >
        <HelpCircleIcon />
      </Box>
    </Tooltip>
  );
}

// A boolean switch whose description sits behind a (?) icon beside the title instead of under it, for options
// whose explanation is too long to show all the time. Sanity's own boolean input prints the description inline,
// so this draws the same bordered row itself.
export function HelpTooltipBooleanInput(props: BooleanInputProps) {
  const { value, onChange, readOnly, elementProps, schemaType } = props;
  return (
    <Card border radius={2} tone={readOnly ? "transparent" : undefined}>
      <Flex align="center">
        <Box padding={3}>
          <Switch
            {...elementProps}
            checked={value === true}
            indeterminate={typeof value !== "boolean"}
            readOnly={readOnly}
            disabled={readOnly}
            onChange={() => onChange(set(value !== true))}
          />
        </Box>
        <Flex flex={1} align="center" gap={2} paddingY={3} paddingRight={3}>
          <Text as="label" htmlFor={elementProps.id} size={1} weight="medium">
            {schemaType.title}
          </Text>
          {schemaType.description && <HelpTooltip text={String(schemaType.description)} />}
        </Flex>
      </Flex>
    </Card>
  );
}
