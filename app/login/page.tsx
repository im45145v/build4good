import Link from 'next/link';
import { redirect } from 'next/navigation';
import { Mail } from 'lucide-react';
import { createClient } from '@/lib/supabase/server';
import { safeNext } from '@/lib/safe-next';
import { sendMagicLink } from '@/lib/send-magic-link';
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

async function handleGitHubLogin(formData: FormData) {
  'use server';
  const next = safeNext(formData.get('next'));
  const supabase = await createClient();
  const { data, error } = await supabase.auth.signInWithOAuth({
    provider: 'github',
    options: {
      redirectTo: `${process.env.NEXT_PUBLIC_SITE_URL}/auth/callback?next=${encodeURIComponent(next)}`,
    },
  });
  if (error) throw error;
  return redirect(data.url);
}

async function handleMagicLink(formData: FormData) {
  'use server';
  const email = formData.get('email') as string;
  const next = safeNext(formData.get('next'));
  await sendMagicLink(email, next);
}

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string }>;
}) {
  const { next } = await searchParams;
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
              <Label htmlFor="email">Email address</Label>
              <Input
                id="email"
                name="email"
                type="email"
                placeholder="you@example.com"
                autoComplete="email"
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