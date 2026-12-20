import type { Metadata, Viewport } from "next";
// Self-hosted variable fonts (static assets, no runtime font fetch: Cloudflare-friendly).
import "@fontsource-variable/fraunces/opsz.css";
import "@fontsource-variable/hanken-grotesk/wght.css";
import "@fontsource-variable/jetbrains-mono/wght.css";
import "./globals.css";
import Nav, { type NavUser } from "@/components/nav";
import SiteFooter from "@/components/site-footer";
import { createClient } from "@/lib/supabase/server";
import { siteUrl } from "@/lib/site";

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl()),
  title: {
    default: "build4good: a workshop for ideas that help people",
    template: "%s",
  },
  description:
    "Post an idea and let lawyers, architects, designers, clinicians and coders weigh in. A team forms, they build it, and it ships.",
  applicationName: "build4good",
  keywords: ["social impact", "open source", "volunteering", "community", "ideas", "civic tech"],
  alternates: {
    types: {
      "application/rss+xml": [
        { url: "/feed.xml", title: "build4good: latest ideas" },
        { url: "/feed.xml?type=threads", title: "build4good: latest threads" },
      ],
    },
  },
  openGraph: { siteName: "build4good", type: "website", locale: "en_US" },
  twitter: { card: "summary_large_image" },
};

export const viewport: Viewport = {
  colorScheme: "light dark",
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#f6efe1" },
    { media: "(prefers-color-scheme: dark)", color: "#1d1812" },
  ],
};

// Runs before paint so the saved/system theme is applied without a flash.
const themeScript = `(function(){try{var t=localStorage.getItem('theme');var d=t?t==='dark':window.matchMedia('(prefers-color-scheme: dark)').matches;document.documentElement.classList.toggle('dark',d);}catch(e){document.documentElement.classList.add('dark');}})();`;

export default async function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  let navUser: NavUser | null = null;
  if (user) {
    const { data: profile } = await supabase
      .from("users")
      .select("name, github_username, avatar_url, is_admin")
      .eq("id", user.id)
      .maybeSingle();
    navUser = { email: user.email, ...(profile ?? {}) };
  }

  return (
    <html
      lang="en"
      suppressHydrationWarning
      className="h-full antialiased"
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
      </head>
      <body className="min-h-full flex flex-col">
        <a
          href="#main-content"
          className="sr-only z-[100] rounded-md bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground shadow-lg focus:not-sr-only focus:fixed focus:left-4 focus:top-4"
        >
          Skip to content
        </a>
        <Nav user={navUser} />
        <div id="main-content" tabIndex={-1} className="flex-1 outline-none">
          {children}
        </div>
        <SiteFooter />
      </body>
    </html>
  );
}
