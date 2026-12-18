import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  images: {
    qualities: [10, 25, 50, 75, 90],
  },
  cacheComponents: true,
  experimental: {
    globalNotFound: true,
  },
};

export default nextConfig;
