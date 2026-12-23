import { GithubInfo } from 'fumadocs-ui/components/github-info';
import { isGuide } from '@/lib/access';
import { requireViewer } from '@/lib/viewer';
import { source } from '@/lib/source';
import {
  DocsBody,
  DocsDescription,
  DocsPage,
  DocsTitle,
} from 'fumadocs-ui/page';
import { notFound } from 'next/navigation';
import { getMDXComponents } from '@/components/mdx';
import type { Metadata } from 'next';
import { createRelativeLink } from 'fumadocs-ui/mdx';

type Props = { params: Promise<{ slug?: string[] }> };

async function readablePage(props: Props) {
  const viewer = await requireViewer();
  const { slug } = await props.params;
  const page = source.getPage(slug);
  if (!page || (!viewer.developer && !isGuide(page.url))) notFound();
  return page;
}

export default async function Page(props: Props) {
  const page = await readablePage(props);
  const { body: MDX, toc } = page.data;

  let repository;
  if (page.url === '/docs') {
    const owner = 'dance-engine';
    const repo = 'the-engine';
    repository = await GithubInfo({
      owner,
      repo,
      token: process.env.DOCS_GITHUB_TOKEN,
    }).catch(() => (
      <a
        href={`https://github.com/${owner}/${repo}`}
        className="text-sm text-fd-muted-foreground hover:underline"
        target="_blank"
        rel="noreferrer noopener"
      >
        {owner}/{repo}
      </a>
    ));
  }

  return (
    <DocsPage toc={toc} full={page.data.full}>
      <DocsTitle>{page.data.title}</DocsTitle>
      <DocsDescription>{page.data.description}</DocsDescription>
      {repository}
      <DocsBody>
        <MDX
          components={getMDXComponents({
            // this allows you to link to other pages with relative file paths
            a: createRelativeLink(source, page),
          })}
        />
      </DocsBody>
    </DocsPage>
  );
}

export async function generateMetadata(props: Props): Promise<Metadata> {
  const page = await readablePage(props);

  return {
    title: page.data.title,
    description: page.data.description,
  };
}
