import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { getViewer } from '@/lib/viewer';

export async function GET(_: Request, { params }: { params: Promise<{ filename: string }> }) {
  const { filename } = await params;
  const viewer = await getViewer();
  if (!viewer.developer) return new Response(null, { status: viewer.signedIn ? 403 : 401 });
  if (!/^[a-z0-9-]+\.svg$/.test(filename)) return new Response(null, { status: 404 });

  try {
    const svg = await readFile(join(process.cwd(), 'diagrams', filename), 'utf8');
    return new Response(svg, {
      headers: {
        'Content-Type': 'image/svg+xml',
        'Cache-Control': 'private, no-store',
        'Content-Security-Policy': "default-src 'none'; style-src 'unsafe-inline'; sandbox",
      },
    });
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return new Response(null, { status: 404 });
    throw error;
  }
}
