import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Image de production minimale : ne copie que les fichiers nécessaires (voir Dockerfile).
  output: "standalone",
  poweredByHeader: false,
  // Dépôt d'un rapport PDF (5 Mo au plus, limite du téléversement Airtable) : marge pour l'enveloppe multipart.
  experimental: { serverActions: { bodySizeLimit: "6mb" } },
};

export default nextConfig;
