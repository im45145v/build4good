import { afterEach, describe, expect, it, vi } from 'vitest';
import { postToDiscord } from '@/lib/discord';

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
    await postToDiscord('https://discord.test/hook', { content: 'hi' });
    expect(f).toHaveBeenCalledWith('https://discord.test/hook', expect.objectContaining({
      method: 'POST',
      body: JSON.stringify({ content: 'hi' }),
    }));
  });

  it('logs but does not throw on non-ok', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response('no', { status: 500 }));
    const err = vi.spyOn(console, 'error').mockImplementation(() => {});
    await expect(postToDiscord('https://d.test', { content: 'x' })).resolves.toBeUndefined();
    expect(err).toHaveBeenCalled();
  });

  it('swallows fetch errors', async () => {
    vi.spyOn(globalThis, 'fetch').mockRejectedValue(new Error('boom'));
    const err = vi.spyOn(console, 'error').mockImplementation(() => {});
    await expect(postToDiscord('https://d.test', { content: 'x' })).resolves.toBeUndefined();
    expect(err).toHaveBeenCalled();
  });
});
