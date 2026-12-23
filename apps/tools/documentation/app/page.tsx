import { Card, Cards } from 'fumadocs-ui/components/card';
import { GithubInfo } from 'fumadocs-ui/components/github-info';
import { HomeLayout } from 'fumadocs-ui/layouts/home';
import { baseOptions } from '@/lib/layout.shared';

export default async function Home() {
  const owner = 'dance-engine';
  const repo = 'the-engine';
  const repository = await GithubInfo({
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

  return (
    <HomeLayout {...baseOptions()}>
      <main className="mx-auto w-full max-w-3xl px-6 py-16 md:py-28">
        <h1 className="text-4xl font-bold tracking-tight">Dance Engine</h1>
        <p className="mt-4 mb-8 text-lg text-fd-muted-foreground">
          Welcome to our internal documentation. Find out how we run events,
          sell tickets and support organisers.
        </p>
        <Cards>
          <Card
            href="/docs"
            title="Docs"
            description="Explore how the platform works and the processes we follow."
          />
          <Card
            href="/docs/api"
            title="API reference"
            description="Browse the Dance Engine API and try out requests."
          />
        </Cards>
        <div className="mt-8">{repository}</div>
      </main>
    </HomeLayout>
  );
}
