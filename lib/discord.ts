export type DiscordPayload = { content: string };

/**
 * The only URLs the worker will POST to. Mirrors the CHECK constraint `projects_webhook_ok` (migration 0015) so a
 * value that somehow got past the database still cannot turn this into an SSRF primitive.
 */
export const DISCORD_WEBHOOK_PATTERN =
  /^https:\/\/(canary\.|ptb\.)?discord(app)?\.com\/api\/webhooks\/\d+\/[A-Za-z0-9_-]+$/i;

export function isDiscordWebhookUrl(url: string): boolean {
  return url.length <= 200 && DISCORD_WEBHOOK_PATTERN.test(url);
}

/**
 * Defuse mentions in user-controlled text (project titles): `@everyone` / `@here`, `<@id>`, `<@&role>`. Discord is also
 * told `allowed_mentions: { parse: [] }`, so this is defence in depth and keeps the text readable.
 */
export function sanitizeDiscordContent(content: string): string {
  return content
    .replace(/@(everyone|here)/gi, '@\u200b$1')
    .replace(/<@([!&]?\d+)>/g, '<@\u200b$1>')
    .slice(0, 2000);
}

// Fire-and-forget. Never throws, never blocks the caller, never surfaces
// errors to the user — failures are logged for the operator only.
export async function postToDiscord(
  url: string | null | undefined,
  payload: DiscordPayload
): Promise<void> {
  if (!url) return;
  if (!isDiscordWebhookUrl(url)) {
    console.error('[build4good] Discord webhook skipped: URL is not a Discord webhook');
    return;
  }

  try {
    const response = await fetch(url, {
      method: 'POST',
      redirect: 'manual',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        content: sanitizeDiscordContent(payload.content),
        allowed_mentions: { parse: [] },
      }),
    });

    if (!response.ok) {
      console.error(
        `[build4good] Discord webhook responded ${response.status}`
      );
    }
  } catch (error) {
    console.error(
      '[build4good] Discord webhook failed:',
      (error as Error).message
    );
  }
}
