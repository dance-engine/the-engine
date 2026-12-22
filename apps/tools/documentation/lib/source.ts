import { docs } from '@/.source';
import { loader } from 'fumadocs-core/source';
import { docsRoute } from './shared';

// MDX 11 can return a lazy file list. Core 15 expects the resolved array.
function resolveFiles<T>(files: T[] | (() => T[])) {
  return typeof files === 'function' ? files() : files;
}

export const source = loader({
  baseUrl: docsRoute,
  source: { files: resolveFiles(docs.toFumadocsSource().files) },
});
