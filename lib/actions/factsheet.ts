'use server';

import { revalidatePath } from 'next/cache';
import { createClient } from '@/lib/supabase/server';
import type { ActionState } from '@/lib/actions/projects';

function normalize(values: string[]): string[] {
  return Array.from(
    new Set(values.map((value) => value.trim()).filter(Boolean))
  ).slice(0, 40);
}

export async function updateFactSheet(input: {
  projectId: string;
  features: string[];
  techStack: string[];
}): Promise<ActionState> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: 'AUTH_REQUIRED' };

  const { data: canEdit } = await supabase.rpc('can_edit_factsheet', {
    p_project_id: input.projectId,
  });
  if (!canEdit) return { error: 'You cannot edit this fact sheet.' };

  const { data: project } = await supabase
    .from('projects')
    .select('id, slug, features, tech_stack')
    .eq('id', input.projectId)
    .maybeSingle();
  if (!project) return { error: 'Project not found.' };

  const features = normalize(input.features);
  const techStack = normalize(input.techStack);
  const oldFeatures = (project.features ?? []) as string[];
  const oldTech = (project.tech_stack ?? []) as string[];

  const featuresChanged =
    JSON.stringify(features) !== JSON.stringify(oldFeatures);
  const techChanged = JSON.stringify(techStack) !== JSON.stringify(oldTech);

  if (!featuresChanged && !techChanged) {
    return { ok: true, message: 'Nothing to save.' };
  }

  const { error } = await supabase
    .from('projects')
    .update({
      features,
      tech_stack: techStack,
      updated_at: new Date().toISOString(),
    })
    .eq('id', project.id);
  if (error) return { error: error.message };

  const entries: Record<string, unknown>[] = [];
  if (featuresChanged) {
    entries.push({
      project_id: project.id,
      actor_id: user.id,
      action: 'fact_sheet_updated',
      meta: { field: 'features', old: oldFeatures, new: features },
    });
  }
  if (techChanged) {
    entries.push({
      project_id: project.id,
      actor_id: user.id,
      action: 'fact_sheet_updated',
      meta: { field: 'tech_stack', old: oldTech, new: techStack },
    });
  }
  if (entries.length > 0) {
    await supabase.from('activity_log').insert(entries);
  }

  revalidatePath(`/projects/${project.slug}`);
  return { ok: true, message: 'Fact sheet saved.' };
}