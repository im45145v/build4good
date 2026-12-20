// Keyset pagination cursor for the global needs board: "created_at|id".

const ISO = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d{1,6})?(Z|[+-]\d{2}:\d{2})$/;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function encodeCursor(createdAt: string, id: string): string {
  return btoa(`${createdAt}|${id}`).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export function decodeCursor(raw: string | null | undefined): { createdAt: string; id: string } | null {
  if (!raw || raw.length > 200) return null;
  try {
    const b64 = raw.replace(/-/g, '+').replace(/_/g, '/');
    const [createdAt, id, extra] = atob(b64 + '='.repeat((4 - (b64.length % 4)) % 4)).split('|');
    if (extra !== undefined || !ISO.test(createdAt) || !UUID.test(id)) return null;
    return { createdAt, id };
  } catch {
    return null;
  }
}
