# Commentaires d'analyse signés

Principe (PASSATION.md, CLAUDE.md) : les règles réglementaires (fixes, sourcées) et les commentaires d'analyse (évolutifs, signés) sont toujours affichés séparément. Seule l'administratrice crée, valide ou retire un commentaire (permission `commenter_analyse`, revérifiée dans chaque Server Action).

## Où
Encadré « Commentaire d'analyse » en bas des écrans Vue d'ensemble, Résultats et Efficacité (décision du 09/12/2026 ; Flux, Exploitation et Météo et débit n'en affichent plus, les commentaires déjà rattachés à ces écrans restent dans Airtable). Table Airtable `COMMENTAIRES D'ANALYSE` (`tblm4fJizANHxDVLQ`, voir docs/airtable-schema.md).

## Signature
- Auteur posé côté serveur à partir du compte connecté : « Nom », ou « Claude (assistant IA) pour Nom » si le texte a été rédigé par l'assistant (transparence sur l'origine du texte).
- Date du jour de création ; « Validé le » renseigné à la validation.
- Statut : « À valider » à la création ; transitions permises : à valider → validé ou retiré ; validé → retiré ou à valider (réexamen) ; retiré → à valider. Un commentaire n'est jamais supprimé par l'application.

## Qui voit quoi
- Administratrice : commentaires à valider et validés, avec les boutons ; commentaires retirés dans un volet replié.
- Pilotage et prestataire (décision du 09/12/2026) : commentaires à valider (signalés « à valider ») et validés. Lecture seule : commentaires validés seulement.
- Pour tout compte autre que l'administratrice, diffusion « Sans SOLREM » (par défaut, et si le champ est vide) : caché aux comptes dont l'organisation est SOLREM ; « Tous les comptes » : visible de tous.
- Aucun encadré n'est affiché à un compte qui n'a rien à voir.

## Reste à faire
- Rattacher un commentaire à un prélèvement ou à un paramètre précis, si le besoin apparaît.
