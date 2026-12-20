const DEFAULT = '/';

export function safeNext(value: unknown): string {
  if (typeof value !== 'string') return DEFAULT;
  if (!value.startsWith('/') || value.startsWith('//')) return DEFAULT;
  return value;
}