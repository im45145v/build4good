# TEST_LOG: AI migration 0011

Validated on a local PostgreSQL 16 cluster with the Supabase stub (`docs/architecture/tests/stub.sql`), the real migrations `0001..0004` + `seed.sql`, then `0005..0011`, then the shared harness (`docs/architecture/tests/harness.sql`, `setup.sql`). The AI assertions are in `docs/ai/tests/ai_t.sql` (`run.sh` there is the recreate script; it sources the scratch harness helper used for the 0005..0010 log, adjust the path if you move it).

## Result

**82 assertions, 82 pass, 0 fail** (`ai_t.sql`). Re-applying `0011_ai.sql` on a populated database with `ON_ERROR_STOP=1`: no errors, no data loss.
Regression: the existing architecture suites t1..t6 still pass (395 of 396); the single remaining row is the hard-coded table inventory ("11 pre-existing + 30 new = 41"), which now reads 46 because `0011` adds 5 tables.

| Area | Checked |
|---|---|
| opt-in column | maintainer can flip `projects.ai_enabled`; fact editor is rejected by the guard trigger (42501); a stranger updates 0 rows; anon can read the column |
| `ai_begin_run` gates | single lens by any member; incubation managers only (42501); one active run per idea (AI004); not opted in (AI002); kill switch (AI001); daily neuron budget (AI003); per-user cap (RL001 via `check_rate_limit`); per-idea cap (RL001); invalid kind / lens count (22023); anon cannot execute; incubation creates 1 parent + N child runs |
| `ai_run_gate` | reports `paused` and `project_limit` |
| RLS | anon reads visible outputs and proposals but not hidden outputs or runs; runs visible to the triggerer and managers only; clients cannot insert/update runs, outputs or proposals; non-admin `update ai_settings` changes nothing, admin can; opting out hides all AI content from the public; managers still see hidden outputs; every ai table has RLS |
| accept | need (via `create_need`, discipline mapped from the lens), milestone (with edited title), question thread, risk discussion thread; all authored by the accepting human; AI footer present; activity logged; idempotent (same reference, no duplicate need); rejected/accepted proposals cannot be flipped; members cannot accept or reject; unknown id NF001 |
| dedupe | `unique (project_id, dedupe_key)` (23505) |
| feedback | upsert, one row per user, private to the author, hidden output NF001, bad rating 22023, anon 42501 |
| delete | members denied, manager deletes, proposals survive |
| flags / moderation | `ai_output` is reportable (NF001 for a missing one); moderator unhides; manager hides and restores their own hide; stranger denied |

## Unit tests (Vitest, `tests/ai-*.test.ts`)

102 tests, all passing, no network: prompt envelope and injection (nonce tags, tag look-alikes, caps, PII, invisible characters), schema kit and all ten lens schemas plus synthesizer/guard, proposal extraction and de-dupe, output guard and model guard (fails closed), provider selection, Workers AI and Anthropic adapters (fake binding / fetch), retries and error classification, the mock provider, the orchestrator (budget planning, parallel fan-out, partial failure, synthesizer fallback, invented-item rejection, flag preservation, deadline) and job persistence against an in-memory store.

## Not verified

No real model was called (no keys or binding in this environment): JSON-mode behaviour, token usage fields, real latency and the actual quality of prompts are untested. Behaviour of `after()` on the deployed OpenNext worker, and the `waitUntil` time ceiling, are untested.
