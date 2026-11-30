"use client";

import { useEffect, useRef } from "react";
import { Card, Stack, Text } from "@sanity/ui";
import type { InputProps, ObjectInputProps } from "sanity";

export function PageEditorShell(props: InputProps) {
  if (props.id !== "root" || props.schemaType.name !== "page") {
    return props.renderDefault(props);
  }

  return <PageRootInput {...(props as ObjectInputProps)} />;
}

function PageRootInput(props: ObjectInputProps) {
  const { onFieldGroupSelect, value } = props;
  const isNewPage = !(value as { slug?: { current?: string } } | undefined)?.slug?.current;
  const hasSelectedInitialTab = useRef(false);

  // New pages need a title and address before anything else, so open them on Page settings.
  useEffect(() => {
    if (hasSelectedInitialTab.current) return;
    hasSelectedInitialTab.current = true;
    if (isNewPage) onFieldGroupSelect("settings");
  }, [isNewPage, onFieldGroupSelect]);

  return (
    <Stack space={4}>
      <Card paddingX={3} paddingY={2} radius={2} tone="primary">
        <Text muted size={1}>
          Arrange sections under Content. Title, address and search settings are under Page settings. Changes save automatically as a draft.
        </Text>
      </Card>
      {props.renderDefault(props)}
    </Stack>
  );
}
