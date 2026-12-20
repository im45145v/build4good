// Neuron rates per million tokens, from https://developers.cloudflare.com/workers-ai/platform/pricing/
// (fetched 2026-12; re-check before launch). Unknown models fall back to the 70B rate so budget
// accounting errs on the expensive side.
export const NEURON_RATES: Record<string, { in: number; out: number }> = {
  '@cf/meta/llama-3.1-8b-instruct-fp8-fast': { in: 4119, out: 34868 },
  '@cf/meta/llama-3.1-8b-instruct': { in: 25608, out: 75147 },
  '@cf/meta/llama-3.3-70b-instruct-fp8-fast': { in: 26668, out: 204805 },
  '@cf/meta/llama-3.1-70b-instruct-fp8-fast': { in: 26668, out: 204805 },
  '@cf/openai/gpt-oss-20b': { in: 18182, out: 27273 },
  '@cf/openai/gpt-oss-120b': { in: 31818, out: 68182 },
  '@cf/mistralai/mistral-small-3.1-24b-instruct': { in: 31876, out: 50488 },
  '@cf/google/gemma-3-12b-it': { in: 31371, out: 50560 },
  '@cf/qwen/qwen3-30b-a3b-fp8': { in: 4625, out: 30475 },
};
const FALLBACK = { in: 26668, out: 204805 };

export function neuronsFor(model: string, tokensIn: number, tokensOut: number): number {
  const r = NEURON_RATES[model] ?? FALLBACK;
  return Math.round(((tokensIn * r.in + tokensOut * r.out) / 1_000_000) * 100) / 100;
}

/** Rough pre-flight estimate used by the budget planner (chars/4 for input). */
export function estimateTokens(text: string): number {
  return Math.ceil(text.length / 4);
}
