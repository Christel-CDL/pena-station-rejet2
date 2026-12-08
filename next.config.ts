import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Image de production minimale : ne copie que les fichiers nécessaires (voir Dockerfile).
  output: "standalone",
  poweredByHeader: false,
};

export default nextConfig;
