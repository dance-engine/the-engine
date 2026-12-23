import type { Document } from 'fumadocs-openapi';
import { createOpenAPI } from 'fumadocs-openapi/server';
import { APIPlayground } from 'fumadocs-openapi/playground';
import { APIPage, type ApiPageProps } from 'fumadocs-openapi/ui';
import defaultMdxComponents from 'fumadocs-ui/mdx';
import type { MDXComponents } from 'mdx/types';
import spec from '../.generated/openapi.json';

const openapi = createOpenAPI({
  // Generated MDX uses this path as its document ID. Bundle the spec with the server.
  input: async () => ({ './.generated/openapi.json': spec as Document }),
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
