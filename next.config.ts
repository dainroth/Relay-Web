import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Forward /api/* to the Relay backend (Relay/apps/web) so the browser stays same-origin:
  // no CORS needed, and Supabase auth cookies reach the API routes.
  async rewrites() {
    const api = process.env.RELAY_API_URL ?? "http://localhost:3001";
    return [{ source: "/api/:path*", destination: `${api}/api/:path*` }];
  },
  cacheComponents: true,
  partialPrefetching: true,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
