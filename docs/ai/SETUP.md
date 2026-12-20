# AI collaborators: setup on Cloudflare

AI is opt-in per idea (`projects.ai_enabled`) and off until a provider is configured. Nothing here is required to run the rest of the site.

## 1. Pick a provider (first match wins)

| Condition | Provider |
|---|---|
| `AI_DISABLED=1` | none (kill switch, also `ai_settings.enabled=false` in the DB) |
| `AI_PROVIDER=mock` | deterministic mock, no network, for tests and keyless local dev |
| `ANTHROPIC_API_KEY` set (and `AI_PROVIDER` not `workers-ai`) | Anthropic via plain `fetch` |
| the `AI` binding exists | Cloudflare Workers AI (free tier works) |
| otherwise | AI shows "unavailable"; the rest of the site is unaffected |

`ai_settings.provider` (`auto|workers-ai|anthropic|mock`) is a DB-level preference used when `AI_PROVIDER` is not set.

## 2. Workers AI binding (wrangler.jsonc is owned by the deploy owner; add this yourself)

```jsonc
// wrangler.jsonc, top level
"ai": { "binding": "AI" }
```

Then regenerate types: `npx wrangler types --env-interface=CloudflareEnv cloudflare-env.d.ts`.
For `next dev` with the real binding call `initOpenNextCloudflareForDev()` in `next.config.ts` (remote mode: `"ai": { "binding": "AI", "remote": true }`). Without it, local dev should use `AI_PROVIDER=mock`. Verified in workerd: with no `AI` binding `readConfig().ai` is `null` (no throw) and the provider resolves to "unavailable" unless `ANTHROPIC_API_KEY` or `AI_PROVIDER=mock` is set. The `ai` snippet is present (commented) in `wrangler.jsonc`; the binding is always remote, so `wrangler dev --local` cannot exercise it.

## 3. Environment variables

| Name | Where | Purpose |
|---|---|---|
| `SUPABASE_SERVICE_ROLE_KEY` | secret (already required) | runs/outputs/proposals are written server-side with the service role |
| `ANTHROPIC_API_KEY` | secret, optional | enables Anthropic |
| `AI_PROVIDER` | var, optional | `workers-ai` / `anthropic` / `mock` |
| `AI_MODEL_FAST`, `AI_MODEL_DEEP` | var, optional | override model IDs (defaults below) |
| `AI_GATEWAY_URL` | var, optional | Anthropic base URL through Cloudflare AI Gateway, e.g. `https://gateway.ai.cloudflare.com/v1/<account>/<gateway>/anthropic` |
| `AI_GATEWAY_ID` | var, optional | gateway id passed to `AI.run(..., { gateway: { id } })` for Workers AI |
| `AI_DISABLED` | var, optional | `1` = paused for everyone |
| `AI_PLAN` | var, optional | `free` (4 lenses, fast models only) or `paid`; default `free` on Workers AI, `paid` otherwise |
| `AI_RUN_TOKEN_BUDGET` | var, optional | projected token cap for one incubation (default 14000 free / 24000 paid) |
| `AI_DEADLINE_MS` | var, optional | wall-clock cap for one incubation (default 55000) |
| `AI_TIMEOUT_MS` | var, optional | per model call (default 45000) |
| `AI_JSON_MODE` | var, optional | `1` forces `response_format: json_schema` on Workers AI for any model |
| `AI_GUARD` | var, optional | `off` skips the second (model) moderation pass |

## 4. Models

Defaults (override with `AI_MODEL_FAST` / `AI_MODEL_DEEP`):

- Workers AI: fast `@cf/meta/llama-3.1-8b-instruct-fp8-fast`, deep `@cf/meta/llama-3.3-70b-instruct-fp8-fast`.
- Anthropic: fast `claude-haiku-5-5`, deep `claude-sonnet-5-5`.

Verified against https://developers.cloudflare.com/workers-ai/platform/pricing/ on 2026-12-20: both Workers AI IDs are listed with these neuron rates per million tokens (input / output): 8B fp8-fast 4,119 / 34,868; 70B fp8-fast 26,668 / 204,805. The spec's `@cf/meta/llama-3.1-8b-instruct-fast` does not exist; the cheap 8B model is `...-fp8-fast`. The non-"fast" `@cf/meta/llama-3.1-8b-instruct` costs about 6x more (25,608 / 75,147).
The free allocation is 10,000 neurons/day, reset 00:00 UTC; paid is $0.011 per 1,000 neurons.
JSON mode (`response_format`) is documented for `llama-3.3-70b-instruct-fp8-fast` and `llama-3.1-8b-instruct` but not for the 8B fp8-fast model, so `response_format` is only sent for documented models (or when `AI_JSON_MODE=1`); every output is validated and retried once regardless.
Newer, possibly better models are on the pricing page (for example `@cf/openai/gpt-oss-120b`, `@cf/mistralai/mistral-small-3.1-24b-instruct`, `@cf/google/gemma-4-26b-a4b-it`); some require the Paid plan. Swap via env, no code change. Rates live in `lib/ai/pricing.ts`.

## 5. Database

Apply `supabase/migrations/0011_ai.sql`. It adds `projects.ai_enabled`, `ai_settings` (single row: kill switch, daily neuron budget, per-user and per-idea caps), `ai_runs`, `ai_outputs`, `ai_proposals`, `ai_feedback`, the RPCs `ai_begin_run`, `ai_run_gate`, `ai_accept_proposal`, `ai_reject_proposal`, `ai_delete_output`, `ai_rate_output`, and extends reports/moderation to `flags.item_type = 'ai_output'`.

Admin controls (until `/admin/ai` exists), as an admin in SQL or the Supabase table editor:

```sql
update ai_settings set enabled = false;                 -- kill switch
update ai_settings set daily_neuron_budget = 6000;       -- Workers AI free tier is 10000
update ai_settings set per_user_daily_runs = 5, per_project_daily_runs = 4;
```

## 6. How a run executes on Workers

`startIncubation` / `runLens` call `ai_begin_run` (auth, opt-in, kill switch, quotas via `check_rate_limit`, budget, one active run per idea), then schedule the work with `after()` (OpenNext maps this to `ctx.waitUntil`). The browser polls `GET /api/ai/runs/{id}` every 2 s for up to 60 s. Runs not finished 150 s after creation read as failed (timeout). Known limit: `waitUntil` work is capped (about 30 s after the response on some plans). The free plan therefore runs only 4 lenses on the 8B model plus one synthesis call; use `AI_PLAN=paid` with a Workers Paid plan (higher limits) or move lens execution to Queues if you need deep models for all lenses.

## 7. Privacy

Only public idea fields and visible forum posts are sent. Emails, phone numbers, IPs and long digit strings are redacted before sending and again on output. Text is processed by Cloudflare (or Anthropic when configured); confirm current data-use terms before launch. Outputs are deleted with the idea (cascade) and managers can delete any output.
