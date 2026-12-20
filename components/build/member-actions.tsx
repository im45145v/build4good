'use client';

import ActionButton from '@/components/build/action-button';
import { btnGhost } from '@/components/build/ui';
import { leaveTeam } from '@/lib/actions/needs';

export function StepBackButton({ projectId }: { projectId: string }) {
  return (
    <ActionButton
      run={() => leaveTeam(projectId)}
      confirm="Step back from this idea? Your credit stays on your profile and you can rejoin any time."
      className={btnGhost}
    >
      Step back
    </ActionButton>
  );
}

export function RemoveMemberButton({ projectId, userId, name }: { projectId: string; userId: string; name: string }) {
  return (
    <ActionButton
      run={() => leaveTeam(projectId, userId)}
      confirm={`Remove ${name} from the team? They keep the credit they earned.`}
      className={btnGhost}
      ariaLabel={`Remove ${name} from the team`}
    >
      Remove
    </ActionButton>
  );
}
