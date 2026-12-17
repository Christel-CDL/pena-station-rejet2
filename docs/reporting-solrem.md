# Reporting SOLREM intersituation

Demande de Christel (17/12/2026), choix validés le même jour (« Oui avec ces choix »). Code : `src/lib/reporting.ts` (calculs purs, testés), `src/lib/airtable/reporting.ts` (lecture et écriture Airtable), `src/app/contrat/actions.ts`, `src/app/contrat/reporting/[id]/page.tsx`.

## Objet

Quand SOLREM dépose sa situation mensuelle, l'application établit le bilan de la période écoulée depuis la situation précédente. Ce reporting est joint à la situation : il s'exporte en PDF (impression du navigateur, bouton « Enregistrer en PDF »).

## Circuit

1. **Dépôt** (SOLREM, `deposer_situation`) : PDF, montant HT, **une ligne par poste facturé**. Pour un forfait, l'avancement facturé sur cette situation (%) ; pour un poste à l'unité (mois, J…), la quantité ; et toujours le montant HT. Les lignes vont dans LIGNES DE SITUATION. Le reporting version 1 est généré aussitôt et soumis à SOLREM. Un échec des lignes ou du reporting n'annule pas le dépôt : l'administratrice peut générer le reporting depuis la ligne de la situation.
2. **Réponse SOLREM** (même droit) : « Je confirme » ou « Je demande une correction ». Pour une correction, une demande par ligne, avec le motif. La réponse ne se modifie pas.
3. **Correction** (administratrice, `aviser_situation`) : elle corrige les données sources (journal, passages, relevés…), puis génère une nouvelle version. Le motif est obligatoire à partir de la version 2 et il est transmis à SOLREM. La version précédente est conservée et marquée « Remplacé ». SOLREM confirme de nouveau.
4. **Contrôles de cohérence** : ils sont calculés à chaque génération et figurent dans le reporting.
5. **Avis de l'administratrice** : il n'est possible qu'une fois le reporting confirmé par SOLREM.
6. **Décision du pilotage PENA** (`decider_situation`, bon à payer). Elle est possible à tout moment, même sans avis ni confirmation, si l'administratrice n'est plus là. L'historique et le courriel le mentionnent : « sans avis CDL », « reporting non confirmé par SOLREM (statut) » ou « sans reporting de la période ».

Rien n'est réécrit : statut de chaque version, « Historique » du reporting et « Historique du circuit » de la situation sont complétés ligne à ligne. Il n'y a pas de nouveau droit. SOLREM répond avec `deposer_situation` (organisation SOLREM, `accesContrat`), l'administratrice régénère avec `aviser_situation`. Tout est revérifié dans chaque Server Action.

## Période

Elle va du lendemain de la situation précédente non refusée jusqu'à la date de la situation. Pour la première situation, elle commence au 1er du mois. Les situations n° 1 et n° 2, décidées avant le 17/12/2026, n'ont pas de reporting.

## Contenu (aucun nom de personne)

- **Situation** : lignes par poste, total, montant déclaré.
- **Présence de SOLREM** : jours distincts, tirés de trois sources :
  - la case « Présence SOLREM » du journal ;
  - les passages réalisés par un compte SOLREM ;
  - les relevés d'organisme SOLREM.

  Les jours sont répartis entre la phase 1 (poste 2.1) et la phase 2 (poste 2.2). La phase 2 commence au début réel le plus ancien des jalons liés au poste 2.2 : tant qu'il est vide, tout est compté en phase 1. Le reporting donne aussi le cumul depuis le début.
- **Passages planifiés** de la période, par statut.
- **Analyses du suivi SOLREM**. Elles comptent les prélèvements du rejet 2 dont le cadre contient « SOLREM ». Elles sont réparties par point et par poste (champ « Poste du contrat » ; à défaut, poste déduit de la date et signalé). Le cumul est rapproché du nombre prévu à l'engagement.
- **Exploitation** :
  - relevés retenus ;
  - volume traité, par écart d'index du compteur ;
  - recirculations ;
  - voyants d'alarme au rouge.
- **Carnet de maintenance** de la période : organe, intervention, résultat, organisme ; jamais l'opérateur.
- **Journal d'exploitation** de la période.
- **Jalons et engagements** à la date de la situation.

## Contrôles

Statuts : Cohérent, Écart, À vérifier, Pour information. Les contrôles signalent ; ils ne décident pas.

- La somme des lignes est égale au montant HT déclaré (tolérance 1 €).
- Montant de chaque ligne :
  - forfait : avancement × montant du poste ;
  - unité : quantité × prix unitaire (bordereau).
- Cumul avec les situations précédentes non refusées : 100 % au plus, ou quantité du bordereau au plus.
- Postes 2.1 et 2.2 : avancement facturé en cumul comparé à deux indicateurs, avec une marge de 10 points. Ce sont des **indicateurs, pas des règles du contrat** :
  - journées de présence de la phase ÷ 12 journées minimum ;
  - analyses ÷ analyses prévues.
- Poste 2.8 : jours facturés comparés aux jours de « Maintenance corrective » par SOLREM au carnet.
- Poste 2.3 : mois facturés comparés aux mois de la période, et début réel du jalon « 4. Accompagnement à l'exploitation ».
- Postes pour mémoire (1.5, 3.x) : toujours « À vérifier ». Pour 3.x, le nombre de « Changement de média » au carnet est indiqué.
- Pour information : engagement minimal de 12 mois (offre financière VF, « Limites de l'offre ») dès que 2.1, 2.2 ou 2.3 est facturé, et état des engagements chiffrés.
- Analyses de la période encore à valider.

## Données Airtable

Voir `docs/airtable-schema.md` : table REPORTINGS, et champ « Quantité facturée » de LIGNES DE SITUATION. Le contenu et les contrôles sont figés en JSON à la génération. Une version reflète les données telles qu'elles étaient ce jour-là.
