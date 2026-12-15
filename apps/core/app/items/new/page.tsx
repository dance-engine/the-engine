import { redirect } from 'next/navigation';
import KSUID from 'ksuid';

export const dynamic = 'force-dynamic'

export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}) {
  // Keep the query (e.g. ?added= after "Save and add another") for the edit page.
  const query = new URLSearchParams((await searchParams) as Record<string, string>).toString();
  redirect(`/items/${KSUID.randomSync().string}/edit${query ? `?${query}` : ''}`);
}
