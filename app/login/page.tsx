import Link from 'next/link';
import { redirect } from 'next/navigation';
import { headers } from 'next/headers';
import { ArrowLeft, HeartHandshake, Inbox, Mail, ShieldCheck, Sprout } from 'lucide-react';
import { createClient } from '@/lib/supabase/server';
import { safeNext } from '@/lib/safe-next';
import { sendMagicLink } from '@/lib/send-magic-link';
import { guardMagicLinkAsync } from '@/lib/magic-link-guard';
import { LensRing } from '@/components/brand/lens-motifs';
import { Alert } from '@/components/ui/alert';
import { DISCIPLINES } from '@/lib/disciplines';
import { GitHubIcon } from '@/components/icons';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Field } from '@/components/ui/input';


const ERROR_MESSAGES: Record<string, { title: string; body: string }> = {
  oauth: { title: 'GitHub sign-in did not finish', body: 'It was cancelled or failed on the way back. Try again, or use an email link instead.' },
  exchange: { title: 'That sign-in attempt expired', body: 'Start again below. It only takes a moment.' },
  link: { title: 'That link no longer works', body: 'Email links expire after a short while and work once. Ask for a fresh one below.' },
  missing: { title: 'The sign-in link looked incomplete', body: 'It may have been cut off by your email app. Request a new one below.' },
  rate: { title: 'Too many emails requested', body: 'Take a breath and try again in a few minutes. GitHub sign-in still works.' },
  invalid: { title: 'That email does not look right', body: 'Check for typos, for example name@example.org.' },
};

const TRUST = [
  { Icon: HeartHandshake, title: 'Non-commercial', body: 'No ads, no paid tiers. It exists so good ideas find the right people.' },
  { Icon: ShieldCheck, title: 'Your data stays yours', body: 'We keep what we need to run the forum. Your email is never shown or sold.' },
  { Icon: Sprout, title: 'No spam', body: 'Notifications are opt-in and quiet by default. One click to turn them off.' },
];

async function siteUrl() {
  const env = process.env.NEXT_PUBLIC_SITE_URL?.trim();
  if (env) return env.replace(/\/+$/, '');
  const h = await headers();
  const host = h.get('x-forwarded-host') ?? h.get('host');
  const proto = h.get('x-forwarded-proto') ?? 'http';
  return `${proto}://${host}`;
}

// New members pass through /welcome/start, which sends them to the 3-question onboarding once (skippable).
function afterSignIn(target: string) {
  return `/welcome/start?next=${encodeURIComponent(target)}`;
}

async function handleGitHubLogin(formData: FormData) {
  'use server';
  const next = afterSignIn(safeNext(formData.get('next')));
  const supabase = await createClient();
  const { data, error } = await supabase.auth.signInWithOAuth({
    provider: 'github',
    options: {
      redirectTo: `${await siteUrl()}/auth/callback?next=${encodeURIComponent(next)}`,
    },
  });
  if (error) redirect('/login?error=oauth');
  return redirect(data.url);
}

async function handleMagicLink(formData: FormData) {
  'use server';
  const next = safeNext(formData.get('next'));
  const guard = await guardMagicLinkAsync(
    { email: formData.get('email'), website: formData.get('website') },
    await headers()
  );
  const back = (q: string) =>
    `/login?${q}${next !== '/' ? `&next=${encodeURIComponent(next)}` : ''}`;

  if (!guard.ok) {
    if (guard.reason === 'honeypot') return redirect(back('sent=1')); // bot: pretend
    return redirect(back(`error=${guard.reason === 'rate' ? 'rate' : 'invalid'}`));
  }

  try {
    await sendMagicLink(guard.email, afterSignIn(next));
  } catch (error) {
    // Uniform response: don't reveal whether the account exists.
    console.error('[build4good] magic link failed:', (error as Error).message);
  }
  redirect(back('sent=1'));
}

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string; error?: string; sent?: string }>;
}) {
  const { next, error, sent } = await searchParams;
  const errorMessage = error
    ? (ERROR_MESSAGES[error] ?? { title: 'Something went wrong', body: 'Please try again in a moment.' })
    : null;
  const target = safeNext(next);
  const retryHref = target !== '/' ? `/login?next=${encodeURIComponent(target)}` : '/login';

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (user) redirect(target);

  const showSent = Boolean(sent) && !errorMessage;

  return (
    <main className="grid min-h-[calc(100dvh-4rem)] lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]">
      {/* Brand panel: calm, quiet, one motif */}
      <aside className="relative hidden overflow-hidden border-r border-dashed border-input bg-sunken lg:block">
        <div className="relative flex h-full max-w-xl flex-col justify-between gap-12 px-12 py-14 xl:px-16">
          <div className="flex items-center gap-4">
            <LensRing slugs={DISCIPLINES.map((d) => d.slug)} size={88} showCount={false} />
            <p className="t-small max-w-[22ch] text-ink-2">Sixteen kinds of expertise, around one idea.</p>
          </div>
          <div className="grid gap-8">
            <div className="grid gap-4">
              <h1 className="t-display max-w-[14ch]">Good ideas need many hands.</h1>
              <p className="t-lead max-w-[40ch] text-ink-2">
                Bring your professional angle, whatever it is, and help an idea become something real.
              </p>
            </div>
            <ul className="grid gap-5">
              {TRUST.map(({ Icon, title, body }) => (
                <li key={title} className="flex gap-3.5">
                  <span className="mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-full bg-card text-primary ring-1 ring-border">
                    <Icon aria-hidden className="size-[1.1rem]" />
                  </span>
                  <div className="grid gap-0.5">
                    <p className="t-h4">{title}</p>
                    <p className="t-small max-w-[44ch] text-ink-2">{body}</p>
                  </div>
                </li>
              ))}
            </ul>
          </div>
          <p className="t-caption text-ink-3">No password to remember. We sign you in with GitHub or a one-time email link.</p>
        </div>
      </aside>

      {/* Sign-in */}
      <section className="flex items-start justify-center px-5 py-8 sm:items-center sm:px-8 sm:py-16">
        <div className="reveal w-full max-w-md">
          <p className="t-lead mb-6 lg:hidden">Good ideas need many hands. Sign in to add yours.</p>

          <div className="rounded-2xl border border-border bg-card p-6 shadow-sm sm:p-8">
            <div className="mb-6 grid gap-1.5">
              <h2 className="t-h2">{showSent ? 'Check your inbox' : 'Sign in or join'}</h2>
              <p className="t-small text-ink-2">
                {showSent
                  ? 'If that address is valid, a sign-in link is on its way. It works once and expires soon.'
                  : 'New here? Signing in creates your account. It takes under a minute.'}
              </p>
            </div>

            {errorMessage && (
              <Alert kind="danger" title={errorMessage.title} className="mb-5">
                {errorMessage.body}
              </Alert>
            )}

            {showSent ? (
              <div className="grid gap-5">
                <div className="flex flex-col items-center gap-3 rounded-xl border border-dashed border-input bg-sunken px-5 py-8 text-center">
                  <span className="flex size-12 items-center justify-center rounded-full bg-primary-soft text-primary-soft-foreground">
                    <Inbox aria-hidden className="size-6" />
                  </span>
                  <p role="status" className="t-small max-w-[34ch] text-ink-2">
                    Open the email from build4good and tap the link on this device. Nothing there? Check spam, then try again.
                  </p>
                </div>
                <Link href={retryHref} className="inline-flex items-center gap-1.5 text-sm font-semibold text-primary hover:underline">
                  <ArrowLeft aria-hidden className="size-4" />
                  Use a different email
                </Link>
              </div>
            ) : (
              <div className="grid gap-5">
                <form action={handleGitHubLogin}>
                  <input type="hidden" name="next" value={target} />
                  <Button type="submit" size="xl" className="w-full" leadingIcon={<GitHubIcon className="size-4" />}>
                    Continue with GitHub
                  </Button>
                </form>

                <div className="flex items-center gap-3 text-ink-3">
                  <span className="h-px flex-1 bg-border" />
                  <span className="t-caption">or get a link by email</span>
                  <span className="h-px flex-1 bg-border" />
                </div>

                <form action={handleMagicLink} className="grid gap-4">
                  <input type="hidden" name="next" value={target} />
                  {/* Honeypot: hidden from humans, bots fill it. */}
                  <div aria-hidden="true" className="absolute -left-[9999px] h-0 w-0 overflow-hidden">
                    <label htmlFor="website">Website</label>
                    <input id="website" name="website" type="text" tabIndex={-1} autoComplete="off" />
                  </div>
                  <Field label="Email address" htmlFor="email" hint="We will send a one-time link. No password needed.">
                    <Input
                      id="email"
                      name="email"
                      type="email"
                      placeholder="you@example.com"
                      autoComplete="email"
                      maxLength={254}
                      required
                    />
                  </Field>
                  <Button type="submit" variant="secondary" size="lg" className="w-full" leadingIcon={<Mail aria-hidden className="size-4" />}>
                    Email me a sign-in link
                  </Button>
                </form>
              </div>
            )}
          </div>

          <p className="mt-5 text-center text-xs text-ink-3">
            By continuing you agree to be kind. Read{' '}
            <Link href="/about" className="underline underline-offset-4 hover:text-foreground">how this place works</Link>.
          </p>
          <p className="mt-3 text-center text-xs text-ink-3">
            <Link href="/" className="underline-offset-4 hover:text-foreground hover:underline">Back to the ideas</Link>
          </p>
        </div>
      </section>
    </main>
  );
}
