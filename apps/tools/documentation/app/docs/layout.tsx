import { UserButton } from '@clerk/nextjs';
import { FileText, FolderOpen, Link as LinkIcon } from 'fumadocs-ui/internal/icons';
import { DocsLayout } from 'fumadocs-ui/layouts/docs';
import type { Folder } from 'fumadocs-core/page-tree';
import { guidesHome } from '@/lib/access';
import { baseOptions } from '@/lib/layout.shared';
import { source } from '@/lib/source';
import { requireViewer } from '@/lib/viewer';

export default async function Layout({ children }: { children: React.ReactNode }) {
  const viewer = await requireViewer();
  const tree = source.pageTree;
  function section(url: string) {
    const folder = tree.children.find(
      node => node.type === 'folder' && node.index?.url === url,
    );
    if (folder?.type !== 'folder') throw new Error(`Missing docs section at ${url}`);
    return folder;
  }
  const guides = section(guidesHome);
  const sections: Folder[] = [];
  if (viewer.developer) {
    const api = section('/docs/api');
    sections.push(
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
    );
  }
  sections.push({
    ...guides,
    name: 'User guides',
    description: 'Help for Dance Engine users',
    icon: <FolderOpen aria-hidden="true" />,
    root: true,
  });

  return (
    <DocsLayout
      {...baseOptions()}
      githubUrl={viewer.developer ? 'https://github.com/dance-engine/the-engine' : undefined}
      tree={{ name: tree.name, children: sections }}
      sidebar={{
        tabs: viewer.developer ? undefined : false,
        banner: <UserButton />,
      }}
    >
      {children}
    </DocsLayout>
  );
}
