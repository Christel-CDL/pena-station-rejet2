import "server-only";
import { getDocumentProxy } from "unpdf";
import { lignesDesFragments, type Fragment } from "@/lib/lecture-lignes";

/**
 * Texte d'un PDF, ligne par ligne (cellules séparées par « | »), côté serveur. Les rapports des laboratoires sont des
 * PDF texte : pas d'OCR. Un PDF scanné (image) renvoie peu ou pas de lignes : le formulaire reste alors à remplir à la main.
 */
export async function lignesDuPdf(contenu: Uint8Array, pagesMax = 30): Promise<string[]> {
  const doc = await getDocumentProxy(new Uint8Array(contenu));
  const lignes: string[] = [];
  try {
    for (let i = 1; i <= Math.min(doc.numPages, pagesMax); i++) {
      const page = await doc.getPage(i);
      const contenuPage = await page.getTextContent();
      const fragments: Fragment[] = [];
      for (const it of contenuPage.items) {
        if ("str" in it && it.str.trim() !== "") fragments.push({ x: it.transform[4], y: it.transform[5], texte: it.str });
      }
      lignes.push(...lignesDesFragments(fragments));
    }
  } finally {
    await doc.loadingTask.destroy();
  }
  return lignes;
}
