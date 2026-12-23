import { createFromSource } from 'fumadocs-core/search/server';
import { isGuide } from '@/lib/access';
import { source } from '@/lib/source';
import { getViewer } from '@/lib/viewer';

// Keep Fumadocs' cached indexes separate for each audience.
const guides = createFromSource({
  ...source,
  getPages: () => source.getPages().filter(page => isGuide(page.url)),
});
const all = createFromSource(source);

export async function GET(request: Request) {
  const viewer = await getViewer();
  if (!viewer.signedIn) return new Response(null, { status: 401 });
  const response = await (viewer.developer ? all : guides).GET(request);
  response.headers.set('Cache-Control', 'private, no-store');
  return response;
}
