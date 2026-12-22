import { mkdirSync, readFileSync, readdirSync, unlinkSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';

const spec = JSON.parse(readFileSync(new URL('../../../../functions/openapi.json', import.meta.url), 'utf8'));
const output = fileURLToPath(new URL('../content/docs/api/', import.meta.url));
const schemas = spec.components.schemas;
const pages = new Map();
const groups = new Map();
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

function content(message) {
  return Object.entries(message.content ?? {}).map(([mime, media]) =>
    `${type(media.schema ?? {})} (${text(mime)})`).join(', ') || '—';
}

function operation(method, path, op) {
  const security = op.security ?? spec.security ?? [];
  const auth = security.length && security.every(rule => Object.keys(rule).length)
    ? security.map(rule => Object.keys(rule).map(text).join(' + ')).join(' or ')
    : 'No authentication required by the specification';
  const sections = [
    `## ${text(op.summary)}`,
    `\`${method.toUpperCase()} ${path.replaceAll('`', '%60')}\``,
    text(op.description),
    `**Authentication** · ${auth}`,
  ];
  if (op.parameters?.length) {
    sections.push(table(['Parameter', 'In', 'Type', 'Required', 'Description'],
      op.parameters.map(p => [text(p.name), text(p.in), type(p.schema), p.required ? 'Yes' : 'No', text(p.description)])));
  }
  const body = op.requestBody;
  if (body) sections.push(`**Request body** · ${body.required ? 'Required' : 'Optional'} · ${content(body)}`, text(body.description));
  sections.push(table(['Status', 'Description', 'Response body'],
    Object.entries(op.responses).map(([status, response]) => [status, text(response.description), content(response)])));
  return sections.filter(Boolean).join('\n\n');
}

for (const [path, item] of Object.entries(spec.paths)) {
  for (const [method, op] of Object.entries(item)) {
    if (!/^(get|put|post|delete|patch|options|head|trace)$/.test(method)) continue;
    const primary = op.tags?.[0] ?? 'Other';
    const tag = tagNames.get(primary) ?? primary;
    if (!groups.has(tag)) groups.set(tag, []);
    groups.get(tag).push(operation(method, path, op));
  }
}

function page(slug, title, sections) {
  if (!/^[a-z0-9-]+$/.test(slug) || pages.has(slug)) throw new Error(`Invalid or duplicate API slug: ${slug}`);
  pages.set(slug, `---\ntitle: ${JSON.stringify(title)}\n---\n\n${sections.join('\n\n')}\n`);
}

const links = [];
for (const [tag, operations] of [...groups].sort()) {
  const slug = tag.toLowerCase().replace(/[^a-z0-9]+/g, '-');
  page(slug, tag, operations);
  links.push(`- [${text(tag)}](/docs/api/${slug}) (${operations.length})`);
}
page('index', 'API reference', [
  `${text(spec.info.title)} · v${text(spec.info.version)} · OpenAPI ${text(spec.openapi)}`,
  '## Authentication',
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
for (const file of readdirSync(output)) {
  if (file.endsWith('.mdx') && !pages.has(file.slice(0, -4))) unlinkSync(join(output, file));
}
for (const [slug, body] of pages) writeFileSync(join(output, slug + '.mdx'), body);
