import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  cacheComponents: true,
  devIndicators: false,
  distDir: process.env.NEXT_DIST_DIR || ".next",
  partialPrefetching: true,
  async redirects() {
    return [
      { source: "/quiet", destination: "/story/maya", permanent: false },
      { source: "/roadmap", destination: "/limitations", permanent: false },
      { source: "/:p(tonight|model-card|sources|together|partner)", destination: "/how-it-works", permanent: false },
    ];
  },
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
