# Phase 1 – Planning des passages (08/12/2026)

Maquette : `maquettes/Passages.dc.html`. Table Airtable PASSAGES (`docs/airtable-schema.md`). Code : `src/app/passages/`, règles dans `src/lib/passages-regles.ts` (testées).

## Livré
- Écran « Passages » : calendrier mensuel (navigation ‹ ›), liste du mois, formulaire « Planifier un passage » (date, créneau, intervenant, motif, observations), bouton « Annuler » sur un passage prévu.
- Droits : tous les rôles consultent ; planifier et annuler = `planifier_passage` (admin, prestataire), revérifié dans chaque Server Action. Intervenants proposés : comptes actifs « prestataire » et « admin » de UTILISATEURS.
- Contrôles serveur : date réelle, non passée, au plus un an à l'avance ; créneau, motif et intervenant pris dans les listes ; écriture Airtable sans typecast.
- Statut affiché : un passage « Prévu » sans saisie après 18 h (heure de Paris) s'affiche « Non réalisé » ; un passage avec relevé rattaché s'affiche « Réalisé ».
- Récapitulatif (demande du 17/12/2026) : colonne « Compte rendu » de la liste du mois ; pour un passage réalisé, le bouton « Compte rendu » ouvre une fenêtre avec les valeurs du relevé rattaché (date et heure, état du rejet, index, débit, hauteur, pH, pluviomètre, voyants, observations) et le compte rendu de l'intervenant. Relevé antérieur au 17/12/2026 ou saisi dans Airtable : « Non saisi au relevé », renvoi au journal d'exploitation. Relevés supprimés exclus.
- Vue d'ensemble : carte « Prochain passage » et tableau des trois derniers et trois prochains passages.

## Reste à faire
- Saisie mobile (passage imprévu, confirmation « Réalisé » avec relevé rattaché).
- Rappel la veille et alerte de 18 h (envoi d'e-mails, tâche planifiée), écriture du statut « Non réalisé » dans Airtable.
- Répétition automatique les jours de pluie prévus (avec la météo, phase 3).
