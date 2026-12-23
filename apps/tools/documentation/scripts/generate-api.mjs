import { generateFilesOnly } from 'fumadocs-openapi';
import { mkdirSync, readFileSync, readdirSync, unlinkSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';

const spec = JSON.parse(readFileSync(new URL('../../../../functions/openapi.json', import.meta.url), 'utf8'));
const output = 'content/docs/api';
const schemas = spec.components.schemas;
const pages = new Map();
const groups = new Map();
const publicPages = new Set();
const tagNames = new Map([
  ['Event_Brdige', 'EventBridge'],
  ['Organisation', 'Organisations'],
]);

// Escape spec text as data, including MDX expressions and Markdown table separators.
function text(value = '') {
  return String(value).trim().replace(/\s+/g, ' ').replace(/[&<>{}|*_`#\[\]\\~]/g, c => `&#${c.charCodeAt(0)};`);
}

function table(columns, rows) {
  if (!rows.length) return '';
  return [columns, columns.map(() => '---'), ...rows]
    .map(row => `| ${row.join(' | ')} |`).join('\n');
}

function type(schema) {
  if (schema.$ref) {
    const name = schema.$ref.split('/').pop();
    if (!Object.hasOwn(schemas, name)) throw new Error(`Unknown schema: ${schema.$ref}`);
    return `[${text(name)}](/docs/api/schemas#${name.toLowerCase()})`;
  }
  if (schema.items) return `Array of ${type(schema.items)}`;
  if (schema.enum) return schema.enum.map(text).join(' · ');
  return [schema.type, schema.format].filter(Boolean).join(' · ') || 'Unspecified';
}

function fields(schema, prefix = '') {
  return Object.entries(schema.properties ?? {}).flatMap(([key, field]) => {
    const name = prefix + key;
    const details = [text(field.description)];
    for (const constraint of ['minimum', 'minLength', 'default', 'example']) {
      if (constraint in field) details.push(`${constraint} ${text(field[constraint])}`);
    }
    return [
      [text(name), type(field), schema.required?.includes(key) ? 'Yes' : 'No', details.filter(Boolean).join(' · ')],
      ...fields(field.items ?? field, name + (field.items ? '[].' : '.')),
    ];
  });
}

for (const [path, item] of Object.entries(spec.paths)) {
  for (const [method, op] of Object.entries(item)) {
    if (!/^(get|put|post|delete|patch|options|head|trace)$/.test(method)) continue;
    const primary = op.tags?.[0] ?? 'Other';
    const tag = tagNames.get(primary) ?? primary;
    if (!groups.has(tag)) groups.set(tag, []);
    const slug = tag.toLowerCase().replace(/[^a-z0-9]+/g, '-');
    // The documenter can append random UUIDs to operationId. Keep docs links stable.
    const id = method + path.replaceAll(/[{}]/g, '').replaceAll('/', '-').replaceAll('_', '-').toLowerCase();
    const security = op.security ?? spec.security ?? [];
    if (!security.length || security.some(rule => !Object.keys(rule).length)) {
      publicPages.add(`${slug}/${id}.mdx`);
    }
    op.operationId = id;
    op.tags = [slug];
    groups.get(tag).push(`- [${method.toUpperCase()} · ${text(op.summary)}](/docs/api/${slug}/${id})`);
  }
}

function page(slug, title, sections, folder = false) {
  if (!/^[a-z0-9-]+$/.test(slug) || pages.has(slug)) throw new Error(`Invalid or duplicate API slug: ${slug}`);
  pages.set(folder ? slug + '/index' : slug, `---\ntitle: ${JSON.stringify(title)}\n---\n\n${sections.join('\n\n')}\n`);
}

const links = [];
for (const [tag, operations] of [...groups].sort()) {
  const slug = tag.toLowerCase().replace(/[^a-z0-9]+/g, '-');
  page(slug, tag, [operations.join('\n')], true);
  links.push(`- [${text(tag)}](/docs/api/${slug}) (${operations.length})`);
}
page('index', 'API reference', [
  `${text(spec.info.title)} · v${text(spec.info.version)} · OpenAPI ${text(spec.openapi)}`,
  'Playground requests run against **Preview**. Sending a request can change preview data.',
  '## Authentication',
  'For protected operations, paste your current preview Clerk session token in Header → X-Preview-Token. Replace it when it expires.',
  ...Object.entries(spec.components.securitySchemes).map(([name, scheme]) => `**${text(name)}** · ${text(scheme.description)}`),
  '## Endpoints', links.join('\n'),
  `[Browse all ${Object.keys(schemas).length} schemas](/docs/api/schemas)`,
]);
page('schemas', 'Schemas', Object.keys(schemas).sort().map(name => {
  const schema = schemas[name];
  const rows = fields(schema);
  return `## ${name}\n\n${rows.length ? table(['Field', 'Type', 'Required', 'Description'], rows) : type(schema)}`;
}));

mkdirSync(output, { recursive: true });
spec.servers = [{ url: '/api/playground', description: 'Preview' }];
const input = './.generated/openapi.json';
mkdirSync('.generated', { recursive: true });
writeFileSync(input, JSON.stringify(spec));
const generated = await generateFilesOnly({
  input: [input],
  output,
  per: 'operation',
  groupBy: 'tag',
});
for (const { path, content } of generated) {
  const hint = publicPages.has(path)
    ? 'Preview · Public request'
    : 'Preview · Enter your Clerk token in **Header → X-Preview-Token**. Clear it before copying code samples.';
  const key = path.slice(0, -4);
  if (pages.has(key)) throw new Error(`Duplicate operation page: ${key}`);
  pages.set(key, content.replace('<APIPage ', hint + '\n\n<APIPage '));
}
for (const file of readdirSync(output, { recursive: true })) {
  if (file.endsWith('.mdx') && !pages.has(file.slice(0, -4))) unlinkSync(join(output, file));
}
for (const [slug, body] of pages) {
  const file = join(output, slug + '.mdx');
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, body);
}
