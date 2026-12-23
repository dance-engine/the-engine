import { source } from '@/lib/source';
import { FileText, FolderOpen, Link as LinkIcon } from 'fumadocs-ui/internal/icons';
import { DocsLayout } from 'fumadocs-ui/layouts/docs';
import { baseOptions } from '@/lib/layout.shared';

export default function Layout({ children }: { children: React.ReactNode }) {
  // Group the existing routes without changing their URLs or the search index.
  const tree = source.pageTree;
  function section(url: string) {
    const folder = tree.children.find(
      node => node.type === 'folder' && node.index?.url === url,
    );
    if (folder?.type !== 'folder') throw new Error(`Missing docs section at ${url}`);
    return folder;
  }
  const api = section('/docs/api');
  const guides = section('/docs/user-guides');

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
            children: tree.children.filter(node => node !== api && node !== guides),
          },
          {
            ...api,
            name: 'API reference',
            description: 'Endpoints, schemas and playground',
            icon: <LinkIcon aria-hidden="true" />,
            root: true,
          },
          {
            ...guides,
            name: 'User guides',
            description: 'Help for Dance Engine users',
            icon: <FolderOpen aria-hidden="true" />,
            root: true,
          },
        ],
      }}
    >
      {children}
    </DocsLayout>
  );
}
