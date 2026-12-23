import { guidesHome } from '@/lib/access';
import { redirect } from 'next/navigation';

export default function Home() {
  redirect(guidesHome);
}
