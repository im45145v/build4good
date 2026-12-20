import Link from 'next/link';
import { redirect } from 'next/navigation';
import { headers } from 'next/headers';
import { Mail } from 'lucide-react';
import { createClient } from '@/lib/supabase/server';
import { safeNext } from '@/lib/safe-next';
import { sendMagicLink } from '@/lib/send-magic-link';
import { guardMagicLinkAsync } from '@/lib/magic-link-guard';
import { Logo } from '@/components/logo';
import { GitHubIcon } from '@/components/icons';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';

const ERROR_MESSAGES: Record<string, string> = {
  oauth: 'GitHub sign-in was cancelled or failed. Please try again.',
  exchange: 'That sign-in attempt expired. Please try again.',
  link: 'That magic link is invalid or has expired. Request a new one.',
  missing: 'The sign-in link was incomplete. Please try again.',
  rate: 'Too many sign-in emails requested. Please wait a few minutes.',
  invalid: 'Enter a valid email address.',
};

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
  const errorMessage = error ? (ERROR_MESSAGES[error] ?? 'Something went wrong. Please try again.') : null;
  const target = safeNext(next);

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (user) redirect(target);

  return (
    <main className="relative flex min-h-[calc(100vh-4rem)] items-center justify-center overflow-hidden px-6 py-16">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-32 left-1/2 -z-10 h-96 w-[36rem] -translate-x-1/2 rounded-full bg-primary/20 blur-[120px]"
      />

      <div className="w-full max-w-sm">
        <div className="mb-8 flex flex-col items-center text-center">
          <Logo className="size-9 text-primary" />
          <h1 className="mt-4 font-heading text-2xl font-semibold tracking-tight">
            Welcome to build4good
          </h1>
          <p className="mt-1.5 text-sm text-muted-foreground">
            Sign in to help good ideas grow.
          </p>
        </div>

        <Card className="border-border/70 bg-card/70 backdrop-blur">
          <CardHeader className="gap-1.5">
            <CardTitle>Sign in</CardTitle>
            <CardDescription>Continue with GitHub or an email link.</CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-5">
            {errorMessage && (
              <p role="alert" className="rounded-lg bg-destructive/10 px-3 py-2 text-sm text-destructive">
                {errorMessage}
              </p>
            )}
            {sent && !errorMessage && (
              <p role="status" className="rounded-lg bg-primary/10 px-3 py-2 text-sm">
                If that address is valid, a sign-in link is on its way.
              </p>
            )}
            <form action={handleGitHubLogin}>
              <input type="hidden" name="next" value={target} />
              <Button type="submit" size="lg" className="h-10 w-full gap-2">
                <GitHubIcon className="size-4" />
                Continue with GitHub
              </Button>
            </form>

            <div className="flex items-center gap-3">
              <span className="h-px flex-1 bg-border" />
              <span className="text-xs text-muted-foreground">or</span>
              <span className="h-px flex-1 bg-border" />
            </div>

            <form action={handleMagicLink} className="flex flex-col gap-2">
              <input type="hidden" name="next" value={target} />
              {/* Honeypot: hidden from humans, bots fill it. */}
              <div aria-hidden="true" className="absolute -left-[9999px] h-0 w-0 overflow-hidden">
                <label htmlFor="website">Website</label>
                <input id="website" name="website" type="text" tabIndex={-1} autoComplete="off" />
              </div>
              <Label htmlFor="email">Email address</Label>
              <Input
                id="email"
                name="email"
                type="email"
                placeholder="you@example.com"
                autoComplete="email"
                maxLength={254}
                required
              />
              <Button
                type="submit"
                variant="secondary"
                size="lg"
                className="mt-1 h-10 w-full gap-2"
              >
                <Mail className="size-4" />
                Email me a magic link
              </Button>
            </form>

            <p className="text-center text-xs leading-relaxed text-muted-foreground">
              In local development the magic link is printed to your terminal — no
              email service required.
            </p>
          </CardContent>
        </Card>

        <p className="mt-6 text-center text-xs text-muted-foreground">
          <Link href="/" className="underline-offset-4 hover:text-foreground hover:underline">
            Back to home
          </Link>
        </p>
      </div>
    </main>
  );
}