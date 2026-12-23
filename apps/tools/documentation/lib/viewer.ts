import 'server-only';
import { auth, currentUser } from '@clerk/nextjs/server';
import { cache } from 'react';
import { isDeveloper } from './access';

export const getViewer = cache(async () => {
  const user = await currentUser();
  return { signedIn: !!user, developer: !!user && isDeveloper(user.publicMetadata) };
});

export async function requireViewer() {
  const viewer = await getViewer();
  if (!viewer.signedIn) return (await auth()).redirectToSignIn();
  return viewer;
}
