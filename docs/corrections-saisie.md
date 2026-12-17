# Corrections de saisie par l'administratrice

Livré le 08/12/2026. Répond à PASSATION.md : « Chaque saisie est signée de son auteur et horodatée ; une correction par l'admin est tracée » et à la maquette Admin (« Administratrice : tout, plus […] les corrections de saisie »).

## Accès

- Onglet **Corrections** (`/corrections`), visible et accessible avec le droit `corriger_saisie` : **administratrice seule**. Le droit est revérifié dans la page et dans la Server Action ; un autre rôle est renvoyé vers la vue d'ensemble.
- Liste des relevés du plus récent au plus ancien (40 par défaut, lien « Afficher tous les relevés »), avec l'état « Validé CDL » et la date de dernière correction.

## Ce qui se corrige

Date, heure, état du rejet, les 11 mesures (pH, température, conductivité, turbidité entrée et sortie, index compteur, débit, niveau du bassin), échantillons envoyés et leur référence, observations, compte rendu du passage (depuis le 17/12/2026), case « Validé CDL ».

Ne se corrigent **jamais** : l'auteur de la mesure, l'organisme, l'origine, le compte qui a saisi (« Saisi par ») et l'horodatage d'enregistrement. La mesure reste signée de qui l'a faite.

## Traçabilité

Chaque correction :

1. exige un **motif** (5 caractères au moins, 500 au plus) ;
2. n'écrit dans Airtable que les champs réellement modifiés (refus si rien n'a changé) ;
3. ajoute une ligne au champ **Historique des corrections**, sans jamais réécrire les lignes existantes, par exemple :
   `08/12/2026, correction par Christel Lacome — pH sortie : 7,2 → 7,4. Motif : fiche papier relue` ;
4. met à jour **Corrigé le** et, si la date ou l'heure change, le libellé du relevé.

L'historique est affiché sur la fiche du relevé. Il ne contient que le nom de la personne qui corrige (pas d'e-mail ni de téléphone) ; les journaux serveur ne contiennent que le type d'erreur.

## Contrôles

- Mêmes bornes physiques que la saisie terrain (`MESURES`, `src/lib/saisie-regles.ts`) ; date non future ; heure HH:MM ; état du rejet dans la liste fermée.
- Pas de fenêtre de 7 jours : une erreur ancienne doit pouvoir être corrigée.
- Une case vidée **efface** la valeur (« (vide) » dans l'historique), elle n'est jamais remplacée par 0.
- Index compteur : s'il est modifié, ou si le relevé change de date ou d'heure, il doit rester entre l'index du relevé antérieur et celui du relevé postérieur. Une incohérence ancienne ne bloque pas la correction d'un autre champ.

## Ce qui n'est pas recalculé (signalé après enregistrement)

- La date du **passage** lié n'est pas modifiée si la date du relevé change : vérifier le planning.
- Le **journal d'exploitation** n'est pas mis à jour si l'état du rejet change (début de recirculation) : ajouter ou corriger l'événement à la main.

## Code

- Règles pures et testées : `src/lib/correction-saisie.ts` (`validerCorrection`, `ligneHistorique`, `historiqueComplete`, `avertissements`).
- Airtable : `lireRelevesCorrigeables`, `appliquerCorrection` dans `src/lib/airtable/releves.ts`.
- Écrans : `src/app/corrections/page.tsx`, `src/app/corrections/[id]/page.tsx` et `CorrectionForm.tsx` ; action `src/app/corrections/actions.ts`.

## Hors périmètre

Les résultats de laboratoire (prélèvements, analyses) ne se corrigent pas ici : la validation des prélèvements et le devenir des eaux traitées restent sur l'écran Résultats.

## Suppression d'un relevé

Ajoutée le 09/12/2026 à la demande de Christel : bouton **Supprimer** à côté de **Corriger** dans la liste des relevés (`/corrections/[id]/supprimer`), administratrice seule (`corriger_saisie`, revérifié dans la page et dans la Server Action `supprimerReleve`).

- Une page de confirmation récapitule le relevé (auteur, état, pH, index, débit, validation CDL) et avertit si le relevé est **validé CDL** ou **rattaché à un passage** (le passage reste « Réalisé »).
- **Motif obligatoire** (5 caractères au moins) et case « Je confirme la suppression » cochée.
- Le relevé **n'est pas effacé d'Airtable** : le champ **Supprimé le** (`fldKvl0kmuXbHvarw`) est daté et une ligne est ajoutée à l'historique, par exemple `09/12/2026, suppression par Christel Lacome. Motif : saisie de test`.
- Dès lors, l'app l'ignore partout : écrans, conformité, flux, volumes (index compteur), efficacité, début de recirculation (`estSupprime`, `src/lib/airtable/releves-regles.ts`).
- Les relevés supprimés sont listés, repliés, en bas de l'onglet Corrections (date, auteur, date de suppression, motif).
- Annuler une suppression : vider « Supprimé le » dans Airtable. Effacer définitivement : supprimer la ligne dans Airtable (à éviter pour une donnée d'autosurveillance).

Pourquoi une suppression « logique » plutôt qu'un effacement : un relevé d'exploitation peut servir de pièce en cas de contrôle de l'inspection des installations classées ou de litige ; la règle du projet est de ne jamais réécrire ni perdre une trace (comme pour les corrections et les comptes).
