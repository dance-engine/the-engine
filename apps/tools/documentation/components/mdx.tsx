import { createOpenAPI } from 'fumadocs-openapi/server';
import { APIPlayground } from 'fumadocs-openapi/playground';
import { APIPage, type ApiPageProps } from 'fumadocs-openapi/ui';
import defaultMdxComponents from 'fumadocs-ui/mdx';
import type { MDXComponents } from 'mdx/types';

const openapi = createOpenAPI({
  input: ['./.generated/openapi.json'],
  renderer: {
    APIPlayground(props) {
      // The server attaches the Clerk session. Keep the credential form disabled.
      return <APIPlayground {...props} client={{ securities: [] }} />;
    },
  },
});

export function getMDXComponents(components?: MDXComponents) {
  return {
    ...defaultMdxComponents,
    APIPage: (props: ApiPageProps) => <APIPage {...openapi.getAPIPageProps(props)} />,
    ...components,
  } satisfies MDXComponents;
}

export const useMDXComponents = getMDXComponents;

declare global {
  type MDXProvidedComponents = ReturnType<typeof getMDXComponents>;
}
