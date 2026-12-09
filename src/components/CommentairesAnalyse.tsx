// Encadré « Commentaire d'analyse » commun aux écrans : évolutif, signé, séparé des règles réglementaires.
// Composant serveur : lit lui-même les commentaires ; une lecture impossible n'empêche pas l'écran de s'afficher.
import type { Utilisateur } from "@/lib/airtable/utilisateurs";
import { lireCommentaires } from "@/lib/airtable/commentaires";
import { can } from "@/lib/auth/roles";
import { commentairesDe, type Commentaire, type Ecran } from "@/lib/commentaires";
import { dateLongue } from "@/lib/format";
import { modifierStatutCommentaire } from "@/app/commentaires/actions";
import { CommentaireForm } from "./CommentaireForm";

function Bouton({ c, vers, libelle }: { c: Commentaire; vers: string; libelle: string }) {
  return (
    <form action={modifierStatutCommentaire}>
      <input type="hidden" name="id" value={c.id} />
      <input type="hidden" name="statut" value={vers} />
      <button type="submit" className="bouton bouton-secondaire">{libelle}</button>
    </form>
  );
}

function Signature({ c }: { c: Commentaire }) {
  return (
    <p className="commentaire-signature">
      Évolutif · {c.redigePar} · {dateLongue(c.date)} ·{" "}
      {c.statut === "Validé" ? <span className="commentaire-valide">validé{c.valideLe ? ` le ${dateLongue(c.valideLe)}` : ""}</span> : <span className="commentaire-a-valider">à valider</span>}
      {c.diffusion === "Sans SOLREM" ? " · non diffusé à SOLREM" : ""}
    </p>
  );
}

export async function CommentairesAnalyse({ ecran, utilisateur }: { ecran: Ecran; utilisateur: Utilisateur }) {
  const admin = can(utilisateur.role, "commenter_analyse");
  let tous: Commentaire[];
  try {
    tous = await lireCommentaires();
  } catch (e) {
    console.error("[commentaires] lecture impossible :", e instanceof Error ? e.message : "erreur inconnue");
    return admin ? <section className="commentaires-analyse"><p className="carte-note">Commentaires d&apos;analyse momentanément indisponibles.</p></section> : null;
  }
  const visibles = commentairesDe(tous, ecran, utilisateur);
  const retires = admin ? tous.filter((c) => c.ecran === ecran && c.statut === "Retiré") : [];
  if (!admin && visibles.length === 0) return null;
  const idTitre = `commentaires-${ecran.replace(/\W+/g, "-").toLowerCase()}`;

  return (
    <section className="commentaires-analyse" aria-labelledby={idTitre}>
      <h2 id={idTitre}>Commentaire d&apos;analyse</h2>
      {visibles.length === 0 && <p className="carte-note">Aucun commentaire sur cet écran.</p>}
      {visibles.map((c) => (
        <article key={c.id} className={`commentaire${c.statut === "À valider" ? " commentaire-attente" : ""}`}>
          {c.titre && <h3>{c.titre}</h3>}
          <Signature c={c} />
          {c.texte.split(/\n+/).map((p, i) => <p key={i}>{p}</p>)}
          {admin && (
            <div className="commentaire-actions">
              {c.statut === "À valider" && <Bouton c={c} vers="Validé" libelle="Valider" />}
              {c.statut === "Validé" && <Bouton c={c} vers="À valider" libelle="Remettre à valider" />}
              <Bouton c={c} vers="Retiré" libelle="Retirer" />
            </div>
          )}
        </article>
      ))}
      <p className="carte-note">
        Analyse évolutive, distincte des règles réglementaires. Chaque commentaire porte son auteur et sa date ; seule l&apos;administratrice peut en ajouter ou les valider.
        {admin && " Un commentaire à valider est visible de vous, du pilotage et du prestataire (signalé « à valider ») ; la lecture seule ne voit que les commentaires validés. « Sans SOLREM » le cache aux comptes SOLREM."}
      </p>
      {admin && retires.length > 0 && (
        <details>
          <summary>Commentaires retirés ({retires.length})</summary>
          {retires.map((c) => (
            <article key={c.id} className="commentaire commentaire-retire">
              <p className="commentaire-signature">{c.redigePar} · {dateLongue(c.date)} · retiré</p>
              <p>{c.texte}</p>
              <Bouton c={c} vers="À valider" libelle="Rétablir (à valider)" />
            </article>
          ))}
        </details>
      )}
      {admin && (
        <details>
          <summary>Ajouter un commentaire</summary>
          <CommentaireForm ecran={ecran} />
        </details>
      )}
    </section>
  );
}
