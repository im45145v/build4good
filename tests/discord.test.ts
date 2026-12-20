import { afterEach, describe, expect, it, vi } from 'vitest';
import { isDiscordWebhookUrl, postToDiscord, sanitizeDiscordContent } from '@/lib/discord';

const HOOK = 'https://discord.com/api/webhooks/123456/abc_DEF-9';

afterEach(() => vi.restoreAllMocks());

describe('postToDiscord', () => {
  it('does nothing for null/undefined/empty url', async () => {
    const f = vi.spyOn(globalThis, 'fetch');
    await postToDiscord(null, { content: 'x' });
    await postToDiscord(undefined, { content: 'x' });
    await postToDiscord('', { content: 'x' });
    expect(f).not.toHaveBeenCalled();
  });

  it('POSTs JSON on success', async () => {
    const f = vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response(null, { status: 204 }));
    await postToDiscord(HOOK, { content: 'hi' });
    expect(f).toHaveBeenCalledWith(HOOK, expect.objectContaining({
      method: 'POST',
      redirect: 'manual',
      body: JSON.stringify({ content: 'hi', allowed_mentions: { parse: [] } }),
    }));
  });

  it('logs but does not throw on non-ok', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response('no', { status: 500 }));
    const err = vi.spyOn(console, 'error').mockImplementation(() => {});
    await expect(postToDiscord(HOOK, { content: 'x' })).resolves.toBeUndefined();
    expect(err).toHaveBeenCalled();
  });

  it('swallows fetch errors', async () => {
    vi.spyOn(globalThis, 'fetch').mockRejectedValue(new Error('boom'));
    const err = vi.spyOn(console, 'error').mockImplementation(() => {});
    await expect(postToDiscord(HOOK, { content: 'x' })).resolves.toBeUndefined();
    expect(err).toHaveBeenCalled();
  });
});

describe('webhook hardening (SEC-04)', () => {
  it('accepts only real discord webhook URLs', () => {
    expect(isDiscordWebhookUrl(HOOK)).toBe(true);
    expect(isDiscordWebhookUrl('https://canary.discord.com/api/webhooks/1/x')).toBe(true);
    for (const bad of [
      'http://discord.com/api/webhooks/1/x',
      'https://discord.com.evil.example/api/webhooks/1/x',
      'https://evil.example/https://discord.com/api/webhooks/1/x',
      'http://169.254.169.254/latest/meta-data/',
      'https://discord.com/api/webhooks/1/x/../../y',
      'https://discord.com/api/webhooks/abc/x',
    ]) {
      expect(isDiscordWebhookUrl(bad), bad).toBe(false);
    }
  });

  it('never fetches a non-discord URL', async () => {
    const f = vi.spyOn(globalThis, 'fetch');
    vi.spyOn(console, 'error').mockImplementation(() => {});
    await postToDiscord('http://169.254.169.254/latest/meta-data/', { content: 'x' });
    expect(f).not.toHaveBeenCalled();
  });

  it('defuses @everyone, @here and raw mentions', () => {
    const out = sanitizeDiscordContent('**@everyone @HERE <@123> <@&456>** moved');
    expect(out).not.toMatch(/@everyone|@here|<@\d|<@&\d/i);
    expect(out).toContain('moved');
  });

  it('sends allowed_mentions parse [] and does not follow redirects', async () => {
    const f = vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response(null, { status: 204 }));
    await postToDiscord(HOOK, { content: '@everyone hi' });
    const init = f.mock.calls[0][1] as RequestInit;
    expect(init.redirect).toBe('manual');
    const body = JSON.parse(init.body as string);
    expect(body.allowed_mentions).toEqual({ parse: [] });
    expect(body.content).not.toContain('@everyone');
  });
});
