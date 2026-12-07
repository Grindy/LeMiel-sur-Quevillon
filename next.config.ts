import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  reactCompiler: true,
  images: {
    // Photos des produits téléversées dans Vercel Blob (#45)
    remotePatterns: [{ protocol: "https", hostname: "*.public.blob.vercel-storage.com", pathname: "/produits/**" }],
  },
  experimental: {
    serverActions: {
      // Photo d'au plus 4 Mo (TAILLE_MAX_IMAGE, src/lib/produit.ts) + les autres champs du formulaire
      bodySizeLimit: "5mb",
    },
  },
};

export default nextConfig;
