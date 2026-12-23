import { defineConfig, defineDocs } from 'fumadocs-mdx/config';

export const docs = defineDocs({ dir: 'content/docs' });

export default defineConfig({
  // Read dimensions at build time, but serve diagrams through the protected route.
  mdxOptions: { remarkImageOptions: { publicDir: process.cwd(), useImport: false } },
});
