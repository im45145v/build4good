import {
  AtSign, Award, BadgeCheck, CircleHelp, HandHeart, MessageCircle, Reply, ShieldAlert, Sparkles, UsersRound, type LucideIcon,
} from 'lucide-react';
import { cn } from 'cn';

const ICON: Record<string, { Icon: LucideIcon; tone: string }> = {
  reply: { Icon: Reply, tone: 'bg-primary-soft text-primary-soft-foreground' },
  mention: { Icon: AtSign, tone: 'bg-primary-soft text-primary-soft-foreground' },
  offer_received: { Icon: HandHeart, tone: 'bg-marker-soft text-marker-soft-foreground' },
  offer_decided: { Icon: BadgeCheck, tone: 'bg-success-soft text-success' },
  need_match: { Icon: Sparkles, tone: 'bg-marker-soft text-marker-soft-foreground' },
  thread_match: { Icon: CircleHelp, tone: 'bg-primary-soft text-primary-soft-foreground' },
  answer_accepted: { Icon: Award, tone: 'bg-success-soft text-success' },
  endorsement: { Icon: MessageCircle, tone: 'bg-success-soft text-success' },
  team_joined: { Icon: UsersRound, tone: 'bg-primary-soft text-primary-soft-foreground' },
  moderation: { Icon: ShieldAlert, tone: 'bg-warning-soft text-warning' },
};

/** Round icon per notification kind; the label sits next to it, so colour is never the only signal. */
export default function KindIcon({ type, className }: { type: string; className?: string }) {
  const { Icon, tone } = ICON[type] ?? { Icon: MessageCircle, tone: 'bg-sunken text-ink-2' };
  return (
    <span aria-hidden className={cn('flex size-9 shrink-0 items-center justify-center rounded-full', tone, className)}>
      <Icon className="size-4.5" />
    </span>
  );
}
