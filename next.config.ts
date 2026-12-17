import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // The monthly report became /reports (monthly and yearly); old links keep working
  // and their ?month= / ?side= carry over.
  async redirects() {
    return [{ source: "/reports/monthly", destination: "/reports", permanent: false }];
  },
  async headers() {
    return [
      {
        // Phones check for a new service worker each time
        source: "/sw.js",
        headers: [
          { key: "Content-Type", value: "application/javascript; charset=utf-8" },
          { key: "Cache-Control", value: "no-cache, no-store, must-revalidate" },
        ],
      },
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
