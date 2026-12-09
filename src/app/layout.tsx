import type { Metadata } from "next";
import "./globals.css";
import { SOUS_TITRE_APP, TITRE_APP } from "@/lib/app";

export const metadata: Metadata = {
  title: `${TITRE_APP} – ${SOUS_TITRE_APP}`,
  description: "Pilotage de la station de traitement des rejets aqueux du rejet 2 (ex-BV4a), PENA METAUX, Mérignac",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="fr">
      <body>{children}</body>
    </html>
  );
}
