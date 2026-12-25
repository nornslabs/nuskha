import type { NextConfig } from "next";

const nextConfig: NextConfig={
  allowedDevOrigins: ['192.168.0.103'],
  /* config options here */
  experimental: {
    agentFeedback: true,
  },
  // R1.2: temporary, because the landing page will take over "/".
  async redirects() {
    return [{ source: "/", destination: "/app", permanent: false }];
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
