import type { Metadata, Viewport } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";
import Nav, { type NavUser } from "@/components/nav";
import SiteFooter from "@/components/site-footer";
import { createClient } from "@/lib/supabase/server";
import { siteUrl } from "@/lib/site";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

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
    { media: "(prefers-color-scheme: light)", color: "#faf6ee" },
    { media: "(prefers-color-scheme: dark)", color: "#1b1712" },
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
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
      </head>
      <body className="min-h-full flex flex-col">
        <a
          href="#main-content"
          className="sr-only z-[100] rounded-lg bg-primary px-4 py-2 text-sm font-medium text-primary-foreground focus:not-sr-only focus:fixed focus:left-4 focus:top-4"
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
