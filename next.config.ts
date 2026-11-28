import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  cacheComponents: true,
  partialPrefetching: true,
  // o login do Spotify em desenvolvimento usa 127.0.0.1 (ele não aceita "localhost")
  allowedDevOrigins: ["127.0.0.1"],
};

export default nextConfig;
