export const guidesHome = '/docs/user-guides';

export function isDeveloper(metadata: Record<string, unknown>) {
  return Array.isArray(metadata.roles) && metadata.roles.includes('developer');
}

export function isGuide(url: string) {
  return url === guidesHome || url.startsWith(guidesHome + '/');
}
