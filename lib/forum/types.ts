import type { PostKind, ThreadKind } from '@/lib/disciplines';

export const FORUM_LIMITS = {
  TITLE_MIN: 3,
  TITLE_MAX: 200,
  BODY_MAX: 10000,
  PAGE_SIZE: 20,
} as const;

export type PersonLite = {
  id: string;
  name: string | null;
  github_username: string | null;
  avatar_url: string | null;
  handle: string | null;
  headline: string | null;
};

export type ThreadRow = {
  id: string;
  project_id: string;
  author_id: string | null;
  type: ThreadKind;
  title: string;
  pinned: boolean;
  locked: boolean;
  resolved_at: string | null;
  accepted_post_id: string | null;
  is_legacy: boolean;
  reply_count: number;
  last_post_at: string;
  created_at: string;
  hidden_at: string | null;
  author: PersonLite | null;
};

export type PostRow = {
  id: string;
  thread_id: string;
  author_id: string | null;
  parent_id: string | null;
  is_op: boolean;
  kind: PostKind;
  lens_discipline_id: number | null;
  body: string;
  disclaimer_version: string | null;
  edited_at: string | null;
  edit_count: number;
  helpful_count: number;
  insightful_count: number;
  needs_evidence_count: number;
  thanks_count: number;
  hidden_at: string | null;
  deleted_at: string | null;
  created_at: string;
  author: PersonLite | null;
};

export function personName(p: PersonLite | null | undefined): string {
  return p?.name ?? p?.github_username ?? p?.handle ?? 'Someone';
}
