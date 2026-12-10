import { redirect } from 'next/navigation';
import KSUID from 'ksuid';

export const dynamic = 'force-dynamic'

export default async function Page() {
  redirect(`/items/${KSUID.randomSync().string}/edit`);
}
