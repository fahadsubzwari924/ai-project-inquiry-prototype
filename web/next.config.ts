import type { NextConfig } from "next";

// The browser only talks to this web origin. /api/* is proxied to the FastAPI service, so the
// workspace cookie is first-party (*.up.railway.app subdomains are separate sites).
// API_INTERNAL_URL is read when `next build` runs: set it on Railway before the build.
const API_INTERNAL_URL = (process.env.API_INTERNAL_URL ?? "http://localhost:8000").replace(/\/+$/, "");

const nextConfig: NextConfig = {
  cacheComponents: true,
  partialPrefetching: true,
  async rewrites() {
    return [{ source: "/api/:path*", destination: `${API_INTERNAL_URL}/api/:path*` }];
  },
  turbopack: {
    // Pin the project root so a stray lockfile in a parent folder isn't picked up.
    root: __dirname,
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
