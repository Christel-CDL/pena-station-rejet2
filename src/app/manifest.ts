import type { MetadataRoute } from "next";
import { TITRE_APP } from "@/lib/app";

// Installation sur l'écran d'accueil (Android) ou sur le bureau (Chrome, Edge).
// Icônes « any » seulement : le logo en haut à droite sortirait de la zone sûre d'une icône « maskable ».
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: TITRE_APP,
    short_name: "Rejet 2",
    description: "Pilotage de la station de traitement des rejets aqueux du rejet 2, PENA METAUX, Mérignac",
    lang: "fr",
    start_url: "/",
    display: "standalone",
    background_color: "#1D1D1B",
    theme_color: "#13302d",
    icons: [
      { src: "/icone-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icone-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
    ],
  };
}
