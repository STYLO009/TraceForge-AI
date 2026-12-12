import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Slim production image (see Dockerfile multi-stage runner).
  output: "standalone",
  // Three.js / R3F: keep heavy 3D bundles out of the initial load.
  experimental: {
    optimizePackageImports: ["lucide-react", "framer-motion", "@react-three/drei"],
  },
  eslint: {
    // Lint runs in CI separately; don't block builds on lint warnings.
    ignoreDuringBuilds: true,
  },
};

export default nextConfig;
