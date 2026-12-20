'use server';

import { revalidatePath } from 'next/cache';
import { createClient } from '@/lib/supabase/server';
import { LIMITS } from '@/lib/constants';
import type { ActionState } from '@/lib/actions/projects';
import { friendlyError, UUID_PATTERN } from '@/lib/actions/errors';

function normalize(values: string[]): string[] {
  return Array.from(
    new Set(
      (Array.isArray(values) ? values : [])
        .map((value) => String(value ?? '').trim())
        .filter(Boolean)
    )
  );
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
  if (!UUID_PATTERN.test(input.projectId)) return { error: 'Project not found.' };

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

  for (const [name, list] of [
    ['Features', features],
    ['Tech stack', techStack],
  ] as const) {
    if (list.length > LIMITS.LIST_MAX_ITEMS)
      return { error: `${name}: at most ${LIMITS.LIST_MAX_ITEMS} items.` };
    if (list.some((item) => item.length > LIMITS.LIST_ITEM_MAX))
      return {
        error: `${name}: each item must be ${LIMITS.LIST_ITEM_MAX} characters or fewer.`,
      };
  }

  const oldFeatures = (project.features ?? []) as string[];
  const oldTech = (project.tech_stack ?? []) as string[];

  const featuresChanged =
    JSON.stringify(features) !== JSON.stringify(oldFeatures);
  const techChanged = JSON.stringify(techStack) !== JSON.stringify(oldTech);

  if (!featuresChanged && !techChanged) {
    return { ok: true, message: 'Nothing to save.' };
  }

  // Fact editors may change only features / tech_stack (guard trigger); the
  // 'fact_sheet_updated' activity rows are written by the database.
  const { error } = await supabase
    .from('projects')
    .update({ features, tech_stack: techStack })
    .eq('id', project.id);
  if (error) return { error: friendlyError(error) };

  revalidatePath(`/projects/${project.slug}`);
  return { ok: true, message: 'Fact sheet saved.' };
}
