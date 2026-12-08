import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Station du rejet 2 – PENA Métaux",
  description: "Pilotage de l'unité de finition du rejet 2 (ex-BV4a)",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="fr">
      <body>{children}</body>
    </html>
  );
}
