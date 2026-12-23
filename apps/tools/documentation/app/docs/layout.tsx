import { source } from '@/lib/source';
import { FileText, Link as LinkIcon } from 'fumadocs-ui/internal/icons';
import { DocsLayout } from 'fumadocs-ui/layouts/docs';
import { baseOptions } from '@/lib/layout.shared';

export default function Layout({ children }: { children: React.ReactNode }) {
  // Group the existing routes without changing their URLs or the search index.
  const tree = source.pageTree;
  const api = tree.children.find(
    node => node.type === 'folder' && node.index?.url === '/docs/api',
  );
  if (api?.type !== 'folder') throw new Error('Missing generated API reference');

  return (
    <DocsLayout
      {...baseOptions()}
      tree={{
        ...tree,
        children: [
          {
            type: 'folder',
            name: 'Docs',
            description: 'Platform guides and team processes',
            icon: <FileText aria-hidden="true" />,
            root: true,
            children: tree.children.filter(node => node !== api),
          },
          {
            ...api,
            name: 'API reference',
            description: 'Endpoints, schemas and playground',
            icon: <LinkIcon aria-hidden="true" />,
            root: true,
          },
        ],
      }}
    >
      {children}
    </DocsLayout>
  );
}
