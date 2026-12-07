import path from "node:path";

import withPWAInit from "@ducanh2912/next-pwa";
import { withSentryConfig } from "@sentry/nextjs";
import type { NextConfig } from "next";

import { DEV_BACKEND_ORIGIN } from "./src/lib/api-base";
import { securityHeaders } from "./src/lib/security-headers";

const withPWA = withPWAInit({
  dest: "public",
  disable: process.env.NODE_ENV === "development",
  register: true,
  fallbacks: {
    document: "/offline",
  },
});

const backendOrigin = (process.env.API_URL ?? `${DEV_BACKEND_ORIGIN}/api/v1`).replace(
  /\/api\/v1\/?$/,
  "",
);

const nextConfig: NextConfig = {
  reactStrictMode: true,
  outputFileTracingRoot: path.join(__dirname, ".."),
  // Avoid Turbopack/webpack splitting @supabase/* into stale SSR chunks in dev.
  serverExternalPackages: [
    "@supabase/supabase-js",
    "@supabase/ssr",
    "@supabase/auth-js",
    "@napi-rs/canvas",
  ],
  outputFileTracingIncludes: {
    "/api/story/[slug]/share-card": ["./assets/fonts/**/*.ttf"],
    "/story/[slug]/opengraph-image": ["./assets/fonts/**/*.ttf"],
  },
  async rewrites() {
    return [
      { source: "/api/v1/:path*", destination: `${backendOrigin}/api/v1/:path*` },
      { source: "/backend-health", destination: `${backendOrigin}/health` },
    ];
  },
  async headers() {
    const base = Object.entries(securityHeaders()).map(([key, value]) => ({
      key,
      value,
    }));
    return [
      {
        source: "/:path*",
        headers: base,
      },
      {
        source: "/verify/:path*",
        headers: [
          ...base,
          {
            key: "Cache-Control",
            value: "public, s-maxage=120, stale-while-revalidate=600",
          },
        ],
      },
      {
        source: "/story/:path*",
        headers: [
          ...base,
          {
            key: "Cache-Control",
            value: "public, s-maxage=60, stale-while-revalidate=300",
          },
        ],
      },
    ];
  },
};

const withPWAConfig = withPWA(nextConfig);

const sentryWebpackPluginOptions = {
  org: process.env.SENTRY_ORG,
  project: process.env.SENTRY_PROJECT,
  silent: !process.env.CI,
  widenClientFileUpload: true,
};

export default process.env.NEXT_PUBLIC_SENTRY_DSN
  ? withSentryConfig(withPWAConfig, sentryWebpackPluginOptions)
  : withPWAConfig;
