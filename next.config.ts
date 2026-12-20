import type { NextConfig } from "next";
import { initOpenNextCloudflareForDev } from "@opennextjs/cloudflare";

// Security headers. A strict script-src CSP is intentionally NOT set: Next.js
// and the inline theme script need per-request nonces to work under one, which
// requires dynamic rendering for every page. frame-ancestors covers clickjacking
// and `base-uri`/`object-src` are safe to lock down without nonces.
const securityHeaders = [
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "X-Frame-Options", value: "DENY" },
  {
    key: "Permissions-Policy",
    value: "camera=(), microphone=(), geolocation=(), interest-cohort=()",
  },
  // SEC-18: HSTS (also set it at the Cloudflare edge), cross-origin opener isolation, tighter CSP directives.
  { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains; preload" },
  { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
  {
    key: "Content-Security-Policy",
    value:
      "base-uri 'self'; object-src 'none'; frame-ancestors 'none'; form-action 'self'; img-src 'self' https: data: blob:",
  },
];

const nextConfig: NextConfig = {
  poweredByHeader: false,
  // Dev only: lets the e2e harness (127.0.0.1) hydrate under `next dev`.
  allowedDevOrigins: ["127.0.0.1"],
  async headers() {
    return [
      { source: "/:path*", headers: securityHeaders },
      {
        source: "/sitemap.xml",
        headers: [
          {
            key: "Cache-Control",
            value: "public, s-maxage=3600, stale-while-revalidate=86400",
          },
        ],
      },
    ];
  },
};

export default nextConfig;

// Exposes Cloudflare bindings (KV, R2...) to `next dev` via getCloudflareContext.
initOpenNextCloudflareForDev();
