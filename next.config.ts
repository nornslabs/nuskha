import type { NextConfig } from "next";

const nextConfig: NextConfig={
  allowedDevOrigins: ['192.168.0.103', 'fragrance-stellar-unsubtly.ngrok-free.dev'],
  /* config options here */
  experimental: {
    agentFeedback: true,
  },
  // R1.2: temporary, because the landing page will take over "/".
  async redirects() {
    return [{ source: "/", destination: "/app", permanent: false }];
  },
  // The browser asks for a new service worker each time, so an old one never stays.
  async headers() {
    return [{ source: "/sw.js", headers: [{ key: "Cache-Control", value: "no-cache" }] }];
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
