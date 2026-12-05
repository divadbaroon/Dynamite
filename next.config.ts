import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  experimental: {
    serverActions: {
      bodySizeLimit: '32mb'
    }
  },
  // chromadb ships as an ESM package that talks to Chroma over HTTP. Keeping it
  // external avoids bundler edge cases on Vercel's Node runtime.
  serverExternalPackages: ['chromadb'],
  eslint: {
    ignoreDuringBuilds: true,
  },
};

export default nextConfig;
