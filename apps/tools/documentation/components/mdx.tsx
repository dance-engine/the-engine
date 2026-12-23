import { createOpenAPI } from 'fumadocs-openapi/server';
import { APIPlayground, type ClientProps } from 'fumadocs-openapi/playground';
import { APIPage, type ApiPageProps } from 'fumadocs-openapi/ui';
import defaultMdxComponents from 'fumadocs-ui/mdx';
import type { MDXComponents } from 'mdx/types';

const authorization = {
  name: 'X-Preview-Token',
  in: 'header',
  required: true,
  schema: { type: 'string' },
} as const;

const openapi = createOpenAPI({
  input: ['./.generated/openapi.json'],
  renderer: {
    APIPlayground(props) {
      const operation = props.method as {
        security?: Record<string, string[]>[];
        parameters?: ClientProps['parameters'];
      };
      if (operation.security && (!operation.security.length || operation.security.some(rule => !Object.keys(rule).length))) {
        return <APIPlayground {...props} />;
      }

      // The built-in auth panel saves credentials in localStorage. A normal header
      // field keeps the manually supplied token in this playground's form only.
      return (
        <APIPlayground
          {...props}
          client={{
            autoComplete: 'off',
            securities: [],
            parameters: [authorization, ...(operation.parameters ?? [])] as ClientProps['parameters'],
          } as Partial<ClientProps>}
        />
      );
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
