import { createMDX } from 'fumadocs-mdx/next';
import { fileURLToPath } from 'node:url';

const withMDX = createMDX();
export default withMDX({
  outputFileTracingIncludes: { '/diagrams/*': ['./diagrams/*.svg'] },
  reactStrictMode: true,
  outputFileTracingRoot: fileURLToPath(new URL('../../../', import.meta.url)),
});
