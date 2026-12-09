import "server-only";
import { createRecord, listRecords, updateRecord } from "./client";
import { TABLES, UTILISATEURS_FIELDS as F } from "./constants";
import { versUtilisateur, type Utilisateur } from "./utilisateurs-regles";
import type { ModificationCompte, NouveauCompte } from "@/lib/comptes";
import { historiqueComplete } from "@/lib/comptes";

export type Compte = Utilisateur & { historique: string };

/** Tous les comptes (actifs, suspendus, expirés) et le nombre d'enregistrements incomplets, écartés (refus par défaut). */
export async function lireComptes(): Promise<{ comptes: Compte[]; incomplets: number }> {
  const enregistrements = await listRecords(TABLES.UTILISATEURS);
  const comptes: Compte[] = [];
  let incomplets = 0;
  for (const r of enregistrements) {
    const u = versUtilisateur(r.id, r.fields);
    if (!u) incomplets += 1;
    else comptes.push({ ...u, historique: typeof r.fields[F.HISTORIQUE] === "string" ? (r.fields[F.HISTORIQUE] as string) : "" });
  }
  return { comptes, incomplets };
}

export async function creerCompte(c: NouveauCompte, ligne: string): Promise<string> {
  const r = await createRecord(TABLES.UTILISATEURS, {
    [F.EMAIL]: c.email,
    [F.NOM]: c.nom,
    [F.ORGANISATION]: c.organisation,
    [F.ROLE]: c.role,
    [F.STATUT]: "Actif",
    [F.FIN_ACCES]: c.finAcces,
    [F.HISTORIQUE]: ligne,
  });
  return r.id;
}

export async function modifierCompte(avant: Compte, m: ModificationCompte, ligne: string): Promise<void> {
  await updateRecord(TABLES.UTILISATEURS, avant.id, {
    [F.NOM]: m.nom,
    [F.ORGANISATION]: m.organisation,
    [F.ROLE]: m.role,
    [F.STATUT]: m.statut,
    [F.FIN_ACCES]: m.finAcces,
    [F.HISTORIQUE]: historiqueComplete(avant.historique, ligne),
  });
}
