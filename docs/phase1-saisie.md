# Phase 1 – Saisie terrain SOLREM (écran `/saisie`)

Maquette : `maquettes/Saisie.dc.html`. Écran pensé pour le téléphone (une colonne, cibles de 44 px, clavier numérique, virgule décimale acceptée).

## Qui

Permission `saisir_passage` : prestataire (SOLREM) et administratrice. Le droit est revérifié dans la page et dans la Server Action `enregistrerPassage` ; l'onglet « Saisie terrain » n'apparaît que pour ces rôles.

## Ce qui est enregistré

Une ligne dans **RELEVÉS D'EXPLOITATION** : date, heure, état du rejet (Rejet ouvert, Recirculation, Pas de rejet), pH / température / conductivité / turbidité en entrée et en sortie, index compteur, débit, niveau du bassin (hauteur d'eau en cm, telle qu'indiquée par les sondes de niveau ou la pige), état des voyants boues et hydrocarbures du coffret d'alarme du décanteur lamellaire (vert, rouge ou non relevé, choix obligatoire depuis le 10/12/2026 ; rouge : événement « Vidange » au journal et e-mail, voir `docs/alertes.md`), pluie lue au pluviomètre manuel du site (mm, facultatif, saisie manuelle, depuis le 10/12/2026), échantillons envoyés et leur référence, observations.

- Signature : Auteur (nom du compte), Saisi par (lien UTILISATEURS), Organisme déduit de l'organisation du compte, Origine « Formulaire ». Horodatage automatique Airtable (« Enregistré le »).
- « Validé CDL » n'est jamais coché par la saisie : la validation reste à l'administratrice.
- Le volume du jour n'est pas calculé ici : l'index du compteur saisi sert, une fois le relevé validé, au volume du jour des flux (`docs/regles-calcul.md`, décision du 10/12/2026).

Puis le passage est confirmé :

- passage prévu choisi dans la liste → statut « Réalisé » et lien vers le relevé ;
- « passage imprévu » → création d'un passage Réalisé, case Imprévu cochée, motif choisi, créneau déduit de l'heure (avant 13 h : matin).

Si le relevé est enregistré mais que le passage ne peut pas être mis à jour, l'écran le dit et demande de prévenir l'administratrice.

## Contrôles (côté serveur, `src/lib/saisie-regles.ts`, testés)

| Contrôle | Effet |
|---|---|
| Date pas dans le futur, au plus 7 jours en arrière | Refus |
| Date = date du passage choisi | Refus sinon |
| Passage proposé : statut Airtable « Prévu », sans relevé, à son nom (l'administratrice voit tous les passages), dans les 7 derniers jours | Liste fermée |
| Heure HH:MM, état du rejet obligatoire, motif obligatoire si imprévu | Refus |
| Bornes physiques larges (pH 0–14, température −5–45 °C, débit 0–200 m³/h…) | Refus (faute de frappe) |
| Index compteur ≥ dernier index connu à cette date | Refus, avec consigne si le compteur a été changé |
| Saisie sans aucune mesure, échantillon ni observation | Refus |
| pH sortie hors 5,5 – 8,5 | **Alerte sans refus** (la mesure est un fait et doit être conservée) : avec rejet ouvert → « passer en recirculation et prévenir l'administratrice » ; avec « Pas de rejet » → « ne pas ouvrir le rejet avant retour dans la plage » ; affichée en direct et après enregistrement |

En cas d'erreur, toutes les valeurs saisies sont conservées dans le formulaire.

## Reste à faire

- Photo (pièce jointe Airtable via l'API d'envoi de fichiers) : à arbitrer, attention aux personnes visibles sur les photos (RGPD).
- Alerte automatique (e-mail) sur pH hors plage et sur passage non réalisé à 18 h.

La correction d'une saisie par l'administratrice est livrée : voir `docs/corrections-saisie.md`.
