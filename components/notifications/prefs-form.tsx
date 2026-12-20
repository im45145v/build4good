import { saveNotificationPrefs } from '@/lib/actions/notifications';
import { ALWAYS_ON, KIND_META, NOTIFICATION_KINDS } from '@/lib/people/notifications';
import { Button } from '@/components/ui/button';
import { Switch } from '@/components/ui/input';
import KindIcon from './kind-icon';

export default function PrefsForm({
  prefs,
  weekly,
}: {
  prefs: Map<string, { type: string; in_app: boolean; email: boolean }>;
  weekly: boolean;
}) {
  return (
    <form action={saveNotificationPrefs}>
      <table className="w-full text-sm">
        <thead>
          <tr className="text-left text-xs text-ink-3">
            <th scope="col" className="pb-2 font-semibold">Kind</th>
            <th scope="col" className="w-16 pb-2 text-center font-semibold sm:w-20">In app</th>
            <th scope="col" className="w-16 pb-2 text-center font-semibold sm:w-24">Digest</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-dashed divide-input">
          {NOTIFICATION_KINDS.map((k) => {
            const p = prefs.get(k);
            const locked = ALWAYS_ON.includes(k);
            return (
              <tr key={k}>
                <th scope="row" className="py-3.5 pr-3 text-left font-normal">
                  <span className="flex items-start gap-3">
                    <KindIcon type={k} className="hidden sm:flex" />
                    <span>
                      <span className="font-semibold">{KIND_META[k].label}</span>
                      <span className="block text-[0.8125rem] leading-snug text-ink-2">{KIND_META[k].description}</span>
                    </span>
                  </span>
                </th>
                <td className="text-center align-middle">
                  <Switch name={`inapp_${k}`} defaultChecked={locked ? true : (p?.in_app ?? true)} disabled={locked} aria-label={`${KIND_META[k].label} in app`} />
                </td>
                <td className="text-center align-middle">
                  <Switch name={`digest_${k}`} defaultChecked={p?.email ?? false} aria-label={`${KIND_META[k].label} in weekly digest`} />
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
      <label className="mt-5 flex cursor-pointer items-start justify-between gap-5 rounded-xl border border-border bg-sunken p-4">
        <span className="grid gap-0.5">
          <span className="text-sm font-semibold">Send me the weekly digest</span>
          <span className="text-[0.8125rem] text-ink-2">At most once a week, skipped when there is nothing for you.</span>
        </span>
        <Switch name="email_digest" value="weekly" defaultChecked={weekly} aria-label="Send me the weekly digest" className="mt-0.5" />
      </label>
      <div className="mt-5"><Button type="submit">Save preferences</Button></div>
    </form>
  );
}
