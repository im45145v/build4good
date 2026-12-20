// CSRF defence-in-depth for cookie-authenticated POST routes: the browser-sent
// Origin must name the host the request was actually addressed to. We compare
// hosts (not full origins) because behind Cloudflare / a TLS-terminating proxy
// Next sees an internal scheme and sometimes an internal host. A cross-site
// attacker cannot forge the victim's Host / X-Forwarded-Host headers, so any
// Origin that is not one of our own hosts is still rejected.

type HeaderGetter = { get(name: string): string | null };

function hostOf(value: string | null | undefined): string | null {
  if (!value) return null;
  try {
    return new URL(value).host.toLowerCase();
  } catch {
    return null;
  }
}

export function allowedHosts(headers: HeaderGetter, fallbackOrigin: string, siteUrl?: string | null): Set<string> {
  const hosts = new Set<string>();
  const add = (h: string | null | undefined) => {
    const v = h?.split(',')[0]?.trim().toLowerCase();
    if (v) hosts.add(v);
  };
  add(headers.get('x-forwarded-host'));
  add(headers.get('host'));
  add(hostOf(fallbackOrigin));
  add(hostOf(siteUrl));
  return hosts;
}

/** Fail closed: a missing Origin is accepted only when the browser vouches for same-origin via Sec-Fetch-Site. */
export function isSameOriginRequest(
  headers: HeaderGetter,
  fallbackOrigin: string,
  siteUrl: string | null | undefined = process.env.NEXT_PUBLIC_SITE_URL
): boolean {
  const origin = headers.get('origin');
  if (origin) {
    const originHost = hostOf(origin);
    return originHost !== null && allowedHosts(headers, fallbackOrigin, siteUrl).has(originHost);
  }
  const site = headers.get('sec-fetch-site');
  return site === 'same-origin' || site === 'none';
}
