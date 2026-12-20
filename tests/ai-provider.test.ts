import { describe, expect, it, vi } from 'vitest';
import { AiError } from '@/lib/ai/errors';
import {
  AnthropicProvider, DEFAULT_MODELS, MockProvider, WorkersAiProvider, classifyProviderError, getProvider, selectProviderName, withRetry,
  type AiBinding, type ProviderConfig,
} from '@/lib/ai/provider';
import { neuronsFor } from '@/lib/ai/pricing';

const ai: AiBinding = { run: vi.fn() };
const cfg = (env: Record<string, string>, binding: AiBinding | null = null): ProviderConfig => ({ env, ai: binding });

describe('provider selection', () => {
  it('null when nothing is configured or AI_DISABLED is set', () => {
    expect(selectProviderName(cfg({}))).toBeNull();
    expect(getProvider('fast', cfg({}))).toBeNull();
    expect(selectProviderName(cfg({ AI_DISABLED: '1', ANTHROPIC_API_KEY: 'k' }, ai))).toBeNull();
    expect(selectProviderName(cfg({ AI_DISABLED: 'true', AI_PROVIDER: 'mock' }))).toBeNull();
  });
  it('workers-ai when only the binding exists; anthropic wins when a key is present', () => {
    expect(selectProviderName(cfg({}, ai))).toBe('workers-ai');
    expect(selectProviderName(cfg({ ANTHROPIC_API_KEY: 'k' }, ai))).toBe('anthropic');
  });
  it('AI_PROVIDER forces a choice and requires its prerequisites', () => {
    expect(selectProviderName(cfg({ AI_PROVIDER: 'workers-ai', ANTHROPIC_API_KEY: 'k' }, ai))).toBe('workers-ai');
    expect(selectProviderName(cfg({ AI_PROVIDER: 'workers-ai', ANTHROPIC_API_KEY: 'k' }))).toBeNull();
    expect(selectProviderName(cfg({ AI_PROVIDER: 'anthropic' }, ai))).toBeNull();
    expect(selectProviderName(cfg({ AI_PROVIDER: 'mock' }))).toBe('mock');
  });
  it('DB preference applies when env does not set one', () => {
    expect(selectProviderName(cfg({ ANTHROPIC_API_KEY: 'k' }, ai), 'workers-ai')).toBe('workers-ai');
    expect(selectProviderName(cfg({ AI_PROVIDER: 'mock' }, ai), 'workers-ai')).toBe('mock');
  });
  it('model defaults per tier and env overrides', () => {
    expect(getProvider('fast', cfg({}, ai))!.model).toBe(DEFAULT_MODELS['workers-ai'].fast);
    expect(getProvider('deep', cfg({}, ai))!.model).toBe('@cf/meta/llama-3.3-70b-instruct-fp8-fast');
    expect(getProvider('fast', cfg({ ANTHROPIC_API_KEY: 'k' }, ai))!.model).toBe('claude-haiku-5-5');
    expect(getProvider('deep', cfg({ ANTHROPIC_API_KEY: 'k' }))!.model).toBe('claude-sonnet-5-5');
    expect(getProvider('deep', cfg({ AI_MODEL_DEEP: '@cf/openai/gpt-oss-120b' }, ai))!.model).toBe('@cf/openai/gpt-oss-120b');
  });
});

describe('workers ai provider', () => {
  it('passes messages, parses string and object responses, reports usage + neurons', async () => {
    const run = vi.fn().mockResolvedValueOnce({ response: '{"a":1}', usage: { prompt_tokens: 1000, completion_tokens: 500 } })
      .mockResolvedValueOnce({ response: { a: 2 } });
    const p = new WorkersAiProvider(cfg({}, { run }), '@cf/meta/llama-3.1-8b-instruct-fp8-fast', 5000);
    const a = await p.complete([{ role: 'user', content: 'hi' }], { maxOutputTokens: 100, jsonSchema: { type: 'object' } });
    expect(a.text).toBe('{"a":1}');
    expect(a.neurons).toBeCloseTo(neuronsFor('@cf/meta/llama-3.1-8b-instruct-fp8-fast', 1000, 500));
    expect(run.mock.calls[0][1]).toMatchObject({ max_tokens: 100 });
    expect(run.mock.calls[0][1]).not.toHaveProperty('response_format'); // fp8-fast is prompt-only
    const b = await p.complete([{ role: 'user', content: 'hi' }], { maxOutputTokens: 100 });
    expect(b.text).toBe('{"a":2}');
  });
  it('uses response_format only for JSON-mode models and passes the gateway id', async () => {
    const run = vi.fn().mockResolvedValue({ response: '{}' });
    const p = new WorkersAiProvider(cfg({ AI_GATEWAY_ID: 'gw' }, { run }), '@cf/meta/llama-3.3-70b-instruct-fp8-fast', 5000);
    await p.complete([{ role: 'user', content: 'x' }], { maxOutputTokens: 10, jsonSchema: { type: 'object' } });
    expect(run.mock.calls[0][1].response_format).toEqual({ type: 'json_schema', json_schema: { type: 'object' } });
    expect(run.mock.calls[0][2]).toEqual({ gateway: { id: 'gw' } });
  });
  it('maps errors: daily allocation => budget (no retry), 429 => rate_limited, hang => timeout', async () => {
    const mk = (fn: () => Promise<unknown>) => new WorkersAiProvider(cfg({}, { run: fn as AiBinding['run'] }), 'm', 30);
    await expect(mk(() => Promise.reject(new Error('4006: you have used up your daily free allocation of 10,000 neurons'))).complete([], { maxOutputTokens: 1 }))
      .rejects.toMatchObject({ code: 'budget', retryable: false });
    await expect(mk(() => Promise.reject(new Error('429 Too Many Requests'))).complete([], { maxOutputTokens: 1 }))
      .rejects.toMatchObject({ code: 'rate_limited', retryable: true });
    await expect(mk(() => new Promise(() => {})).complete([], { maxOutputTokens: 1 })).rejects.toMatchObject({ code: 'timeout' });
  });
});

describe('anthropic provider (fetch)', () => {
  const ok = (body: unknown, status = 200) => Promise.resolve(new Response(JSON.stringify(body), { status }));
  it('posts system separately with the right headers and parses text + usage', async () => {
    const f = vi.fn().mockReturnValue(ok({ content: [{ type: 'text', text: '{"x":1}' }], usage: { input_tokens: 10, output_tokens: 5 } }));
    const p = new AnthropicProvider({ env: { ANTHROPIC_API_KEY: 'sk-test' }, fetchImpl: f as unknown as typeof fetch }, 'claude-haiku-5-5', 5000);
    const c = await p.complete([{ role: 'system', content: 'SYS' }, { role: 'user', content: 'U' }], { maxOutputTokens: 50 });
    expect(c).toMatchObject({ text: '{"x":1}', tokensIn: 10, tokensOut: 5, provider: 'anthropic', neurons: 0 });
    const [url, init] = f.mock.calls[0];
    expect(url).toBe('https://api.anthropic.com/v1/messages');
    expect(init.headers['x-api-key']).toBe('sk-test');
    expect(init.headers['anthropic-version']).toBeTruthy();
    const body = JSON.parse(init.body);
    expect(body).toMatchObject({ model: 'claude-haiku-5-5', max_tokens: 50, system: 'SYS', messages: [{ role: 'user', content: 'U' }] });
  });
  it('routes through AI_GATEWAY_URL when set', async () => {
    const f = vi.fn().mockReturnValue(ok({ content: [{ type: 'text', text: 'x' }] }));
    const p = new AnthropicProvider({ env: { ANTHROPIC_API_KEY: 'k', AI_GATEWAY_URL: 'https://gateway.ai.cloudflare.com/v1/a/g/anthropic/' }, fetchImpl: f as unknown as typeof fetch }, 'm', 5000);
    await p.complete([{ role: 'user', content: 'u' }], { maxOutputTokens: 5 });
    expect(f.mock.calls[0][0]).toBe('https://gateway.ai.cloudflare.com/v1/a/g/anthropic/v1/messages');
  });
  it('maps HTTP status to error codes', async () => {
    const mk = (status: number) => new AnthropicProvider({ env: { ANTHROPIC_API_KEY: 'k' }, fetchImpl: (() => ok({}, status)) as unknown as typeof fetch }, 'm', 5000);
    await expect(mk(429).complete([], { maxOutputTokens: 1 })).rejects.toMatchObject({ code: 'rate_limited', retryable: true });
    await expect(mk(503).complete([], { maxOutputTokens: 1 })).rejects.toMatchObject({ code: 'provider', retryable: true });
    await expect(mk(401).complete([], { maxOutputTokens: 1 })).rejects.toMatchObject({ code: 'disabled' });
  });
});

describe('retry + classify', () => {
  it('retries only retryable AiErrors, once', async () => {
    const fn = vi.fn().mockRejectedValueOnce(new AiError('rate_limited', 'x', true)).mockResolvedValue('ok');
    expect(await withRetry(fn, 1, 1)).toBe('ok');
    const fatal = vi.fn().mockRejectedValue(new AiError('budget', 'x', false));
    await expect(withRetry(fatal, 3, 1)).rejects.toMatchObject({ code: 'budget' });
    expect(fatal).toHaveBeenCalledTimes(1);
    const always = vi.fn().mockRejectedValue(new AiError('provider', 'x', true));
    await expect(withRetry(always, 1, 1)).rejects.toBeInstanceOf(AiError);
    expect(always).toHaveBeenCalledTimes(2);
  });
  it('classifies generic errors', () => {
    expect(classifyProviderError(new Error('fetch failed')).code).toBe('provider');
    expect(classifyProviderError(new Error('The operation timed out')).code).toBe('timeout');
  });
});

describe('mock provider', () => {
  it('is deterministic', async () => {
    const msg = [{ role: 'user' as const, content: '<context lens="architect">\nTITLE: Same\n</context>' }];
    const a = await new MockProvider().complete(msg, { maxOutputTokens: 100 });
    const b = await new MockProvider().complete(msg, { maxOutputTokens: 100 });
    expect(a.text).toBe(b.text);
    expect(a.provider).toBe('mock');
  });
});
