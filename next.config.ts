import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  images: {
    formats: ["image/avif", "image/webp"],
    qualities: [10, 25, 50, 75, 80, 85, 90],
    minimumCacheTTL: 2678400,
  },
  outputFileTracingIncludes: {
    "/ngopi/media/[filename]": ["./content/notes-media/**/*"],
  },
  cacheComponents: true,
  partialPrefetching: false,
  experimental: {
    globalNotFound: true,
  },
};

export default nextConfig;
