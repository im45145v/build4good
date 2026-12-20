// Supabase-backed AiStore. SERVER ONLY: uses the service-role client because outputs,
// runs and proposals have no client write policies. Everything loaded for the model is
// filtered for public visibility explicitly (the service role bypasses RLS).
import type { SupabaseClient } from '@supabase/supabase-js';
import type { AiStore, OutputRow, ProposalRow, RunPatch } from './orchestrator';
import { MAX_COMMENTS, type IdeaInput } from './prompts';

type Row = Record<string, unknown>;

export function createSupabaseStore(db: SupabaseClient): AiStore {
  return {
    async loadIdea(projectId: string): Promise<IdeaInput | null> {
      const { data: p } = await db
        .from('projects')
        .select('id, title, summary, body, status, help_needed, hidden_at, ai_enabled, proposer_id')
        .eq('id', projectId)
        .maybeSingle();
      if (!p || p.hidden_at || !p.ai_enabled) return null;

      const [tagsRes, postsRes, rolesRes, teamRes] = await Promise.all([
        db.from('project_tags').select('tags(label)').eq('project_id', projectId),
        db.from('posts').select('body, author_id, created_at').eq('project_id', projectId)
          .is('hidden_at', null).is('deleted_at', null)
          .order('created_at', { ascending: false }).limit(MAX_COMMENTS),
        db.from('project_roles').select('user_id, role').eq('project_id', projectId),
        db.from('team_members').select('user_id, role_label').eq('project_id', projectId).is('left_at', null),
      ]);

      const maintainers = new Set<string>([p.proposer_id as string]);
      for (const r of (rolesRes.data ?? []) as Row[]) if (r.role === 'maintainer') maintainers.add(r.user_id as string);
      const team = new Map<string, string>();
      for (const t of (teamRes.data ?? []) as Row[]) team.set(t.user_id as string, String(t.role_label ?? 'Contributor'));

      const comments = ((postsRes.data ?? []) as Row[]).reverse().map((c) => ({
        role: maintainers.has(c.author_id as string) ? 'maintainer' : team.get(c.author_id as string) ?? 'member',
        text: String(c.body ?? ''),
      }));
      const tags = ((tagsRes.data ?? []) as unknown as { tags: { label: string } | { label: string }[] | null }[])
        .flatMap((r) => (Array.isArray(r.tags) ? r.tags : r.tags ? [r.tags] : []))
        .map((t) => t.label);
      const roleLabels = Array.from(new Set(['maintainer', ...team.values()]));
      return {
        title: String(p.title), summary: String(p.summary ?? ''), body: String(p.body ?? ''), status: String(p.status),
        tags, helpNeeded: (p.help_needed as string[] | null) ?? [], comments, team: roleLabels.map((role) => ({ role })),
      };
    },

    async updateRun(runId: string, patch: RunPatch): Promise<void> {
      const { error } = await db.from('ai_runs').update(patch).eq('id', runId);
      if (error) throw new Error(`ai_runs update failed: ${error.message}`);
    },

    async insertOutput(row: OutputRow): Promise<string> {
      const { data, error } = await db.from('ai_outputs').insert(row).select('id').single();
      if (error || !data) throw new Error(`ai_outputs insert failed: ${error?.message}`);
      return data.id as string;
    },

    async insertProposals(rows: ProposalRow[]): Promise<number> {
      if (!rows.length) return 0;
      const { data, error } = await db
        .from('ai_proposals')
        .upsert(rows, { onConflict: 'project_id,dedupe_key', ignoreDuplicates: true })
        .select('id');
      if (error) throw new Error(`ai_proposals insert failed: ${error.message}`);
      return data?.length ?? 0;
    },
  };
}

export async function loadProviderPreference(db: SupabaseClient): Promise<string> {
  const { data } = await db.from('ai_settings').select('provider').eq('id', true).maybeSingle();
  return (data?.provider as string | undefined) ?? 'auto';
}
