# CLAUDE.md – pena-station-rejet2

Application de pilotage de l'unité de traitement de finition du **rejet 2 (ex-BV4a)** de PENA Métaux (Mérignac), exploitée par SOLREM. Lire `PASSATION.md` avant toute chose.

Pile alignée sur `pena-suivi-app` (décision du 08/12/2026) : Next.js 16 (App Router), React 19, TypeScript, Airtable comme seule source de données, authentification par lien magique, image Docker publiée sur GHCR puis déployée par Christel dans hPanel. **Lire `AGENTS.md` : cette version de Next.js a des changements d'API ; consulter `node_modules/next/dist/docs/` avant d'utiliser une API incertaine.**

## Commandes

- `npm run dev` — serveur local. Copier `.env.example` en `.env` d'abord.
- `npm test` (vitest), `npm run lint`, `npm run build` — doivent passer avant chaque commit.

## Règles métier non négociables

- Conformité = **concentration ET flux** (AP du 23/01/2023, art. 4.3.9.1). Les deux voyants s'affichent séparément.
- Flux du jour = concentration × volume du jour. Volume du jour, dans cet ordre : volume mesuré sur 24 h ; compteur de l'unité (écart d'index entre le relevé validé du jour du prélèvement, au même débit, et le relevé précédent, ramené à 24 h ; relevés espacés de plus de 24 h : tout l'écart, majorant) ; à défaut, débit de traitement lors de la mesure × 24 h, affiché comme majorant : le débit relevé est instantané et la pompe peut être arrêtée entre deux visites (précision du 10/12/2026). Méthode toujours affichée (décision du 10/12/2026, `src/lib/volume-compteur.ts`).
- VLE flux = valeurs de l'AP pour le rejet 2 (débit de référence 1 012,17 m³/j), pas un recalcul.
- Valeur < LQ : conservée comme « < LQ », **jamais 0**. Conforme si LQ ≤ VLE, sinon « non interprétable ».
- pH : plage 5,5 – 8,5.
- Décanteur lamellaire : pas de seuil de vidange chiffré. Le relevé de passage porte l'état des voyants boues et hydrocarbures du coffret d'alarme Labkotec idSET-34 (vert, rouge, ou « non relevé », jamais supposé) ; rouge = entretien à demander (événement « Vidange » au journal + e-mail). Pluie du pluviomètre manuel du site : saisie manuelle au passage (décision du 10/12/2026, rapport de constats CS26-016).
- Trois référentiels : VLE en vigueur (jusqu'au 31/12/2026), VLE au 01/01/2027, proposition Antea vA (non validée, à signaler comme telle). VLE flux Antea = concentration × 32 m³/h × 24 h (Antea a calculé sur 32,7 m³/h, arrondi à 32 par prudence ; variable `DEBIT_CALCUL_ANTEA_M3H`, affichée à droite du bouton Aperçu de l'écran Flux ; décision du 10/12/2026). Le débit pris pour le calcul du référentiel choisi est toujours affiché à cet endroit : 32 m³/h pour Antea, débit de référence de l'AP (1 012,17 m³/j) pour les VLE en vigueur et 2027 (demande du 16/12/2026).
- Relevés d'exploitation : un relevé saisi dans l'app (origine « Formulaire ») est affiché et utilisé dès la saisie, sans validation CDL ; l'intervenant en est responsable et une erreur se traite par une correction de l'administratrice. Un relevé saisi directement dans Airtable reste « à valider » (Validé CDL) avant d'être retenu (`estRetenu`, décision du 16/12/2026). La validation CDL reste requise pour les analyses de laboratoire.
- Résultats Eurofins avec réserve (▲ accréditation retirée, # délai dépassé) : afficher la réserve.
- Eaux recirculées : pas de flux rejeté. Un prélèvement ou un relevé n'est mis en recirculation (« Recirculé vers le bassin », « Recirculation ») **que si SOLREM l'indique** (fiche, relevé ou courriel), jamais sur une déclaration d'un tiers ; à défaut, « Rejeté au milieu » / « Rejet ouvert » (décision du 09/12/2026).
- Vocabulaire : « rejet 2 », jamais « BV4a » seul. Les prélèvements sont repérés par leur date, jamais « Rejet n » ou « Rn ».
- Règles réglementaires (fixes, sourcées) et commentaires d'analyse (évolutifs, signés auteur + date + statut) toujours affichés séparément.

## Affichage

- Conforme : point vert #1F8A4C (avec `aria-label`). Non conforme : carré orange #C2410C. Pas de « × n » de dépassement.
- Tableaux de résultats (écran Résultats) : un dépassement s'affiche par la valeur elle-même en rouge gras #B91C1C (texte « au-dessus du seuil » pour les lecteurs d'écran), sans carré (décision du 09/12/2026).
- Écran Résultats : courbes permanentes pH, conductivité | DCO, MES | métaux totaux, cuivre | zinc, plomb | nickel, cadmium, puis la seconde somme des métaux totaux (Mn+Fe+Co+Ni+Cu+Zn+Ag+Pb) et un paramètre de l'arrêté au choix ; explications longues en fenêtre (pop-up) ; tableau limité aux paramètres tracés ; tableau complet en fenêtre avec tous les paramètres de l'AP, analysés ou non, et les deux sommes de métaux totaux. Les campagnes LPL de 2026 en sortie du décanteur lamellaire sont affichées comme référence « avant finition » (dates jj/mm seules, carrés gris sur le même axe chronologique que les eaux traitées par l'unité, sans regroupement ni séparation), jamais comme rejet après l'unité ; pas de suffixe « déc. » (se lit « décembre »). Toutes les courbes partagent les mêmes abscisses (tous les prélèvements de la période) ; aucun point quand un paramètre n'est pas analysé, le trait s'interrompt (décision du 09/12/2026).
- Écran Efficacité : abattement en barres horizontales (une ligne par paramètre, valeur au bout de la barre), limité aux paramètres mesurés après l'unité ; tableau de référence transposé (paramètres en lignes) (décision du 09/12/2026). Graphique entrée → sortie : boutons de paramètre au-dessus de la légende, bouton choisi sur fond de couleur, légende en pictogrammes dessinés comme dans le graphique (demande du 16/12/2026).
- Écran Flux : % de la VLE flux en une ligne par paramètre (barre jusqu'au maximum de la période, valeur et date au bout, un trait par autre prélèvement, échelle 0–150 %) ; unité et référence avant finition dans deux graphiques (décision du 09/12/2026) : avant finition à gauche, après l'unité à droite, mêmes paramètres dans le même ordre, « non analysé » ou « < LQ » écrit quand un côté n'a pas de valeur (décision du 10/12/2026). Tableau Flux journaliers : en-têtes réduits au symbole du paramètre, ligne « VLE flux » du référentiel choisi juste sous l'en-tête, valeurs alignées sous chaque paramètre ; encadré « Ce qui s'applique » pleine largeur, comme le tableau (demande du 16/12/2026).
- Onglet Validation : pastille rouge #B91C1C portant le nombre d'analyses du rejet 2 non validées (texte « n analyses à valider » pour les lecteurs d'écran), absente à zéro ou si Airtable ne répond pas (demande du 10/12/2026).
- Bilan mensuel pour l'inspection (`/bilan`, administratrice seule) : prélèvements validés seulement, référentiel applicable au mois, règles sourcées et commentaires validés séparés ; PDF produit par l'impression du navigateur.
- Journal d'exploitation (Bilan, Exploitation, Vue d'ensemble) : colonnes Date | Type | Événement | Incidence (+ Statut au bilan), Événement et Incidence à parts égales, Type étroit (« Intervention laboratoire » sur 2 lignes) ; sur téléphone, Exploitation reste empilé (décision du 09/12/2026).
- Dépôt d'un rapport (`/deposer`) : le PDF texte Eurofins ou LPL est lu automatiquement (`src/lib/lecture-rapport.ts`) et préremplit le formulaire, un dépôt par échantillon ; la lecture propose, elle ne valide pas (prélèvement « à valider ») ; réserves ▲ # conservées dans « Valeur rapportée » ; doublon = même n° de dossier au même point, ou même date + point + laboratoire ; aucun nom de personne repris du rapport (décision du 10/12/2026).
- Carnet de maintenance (`/maintenance`, `docs/maintenance.md`, décisions du 16/12/2026) : onglet affiché dès qu'un organe actif existe dans ÉQUIPEMENTS (repères et localisations du PID SOLREM, jamais inventés) ; colonnes Date | Équipement | Localisation | Intervention | Observations et résultats | Intervenant ; filtre par équipement ; échéance seulement si SOLREM a donné la périodicité ; nom de l'opérateur jamais montré aux comptes en lecture ; contre-lavages et nettoyages au carnet seul.
- Écran Météo, carte Prévision : total « x mm en 4 jours » (journée en cours et J+1 à J+3), puis une ligne par jour « jj/mm : x mm » (au dixième de mm, « (aujourd'hui) » sur la première), puis la source en une ligne (modèle, heure du ou des calculs en heure de Paris, secteur) (demandes du 17/12/2026). Carte Volume ruisselé : volume attendu sur les mêmes jours (pluie prévue × surface × coefficient), période écrite. Carte Niveau : hauteur, date et heure du relevé, puis taux de remplissage provisoire = hauteur d'eau ÷ hauteur du bassin, à remplacer par le % des sondes (demande du 17/12/2026).
- Formater les nombres côté app (Airtable renvoie des précisions d'affichage erronées).
- Écrans en français, accessibles (contraste 4.5:1, cibles 44 px), saisie terrain pensée pour le téléphone.

## Sécurité et confidentialité

- Clé Airtable (`AIRTABLE_PAT`) et secrets uniquement côté serveur, dans des variables d'environnement, jamais commités.
- Le cookie de session ne contient que l'e-mail ; rôle, statut et fin d'accès sont relus dans Airtable à chaque requête (`getCurrentUser`). Les droits sont revérifiés dans chaque Server Action, jamais seulement masqués dans l'interface.
- Rôles : admin, pilotage, prestataire, lecture (`src/lib/auth/roles.ts`). Le prestataire (SOLREM, ou personnel PENA dédié à la surveillance avec l'organisation « PENA Métaux ») saisit ses passages et consulte les suivis, sans exports ; s'il est de l'organisation SOLREM, il voit l'onglet Contrat et y dépose ses situations (`accesContrat`). Le pilotage dépose des rapports, planifie les passages du personnel PENA seulement, voit tous les passages et saisit, pour le compte de l'intervenant (SOLREM ou PENA), les relevés remis sur fiche papier et complète le journal d'exploitation (décisions du 08/12/2026).
- Données confidentielles (RGPD) : pas de téléphone ni d'e-mail en dur, pas de données personnelles dans les logs (seulement le type d'erreur).
- Correction d'un relevé : administratrice seule (`corriger_saisie`), motif obligatoire, ligne ajoutée à « Historique des corrections » (jamais réécrit) ; l'auteur de la mesure ne se corrige jamais (`docs/corrections-saisie.md`). Suppression d'un relevé : idem, motif + confirmation ; le relevé est daté « Supprimé le » et ignoré partout dans l'app, jamais effacé d'Airtable.
- Comptes : administratrice seule (`gerer_comptes`, onglet Comptes). Le rôle admin ne s'attribue ni ne se modifie depuis l'app (Airtable seulement) ; on ne modifie pas son propre compte ; on suspend, on ne supprime pas ; chaque opération ajoute une ligne à « Historique du compte » (`docs/administration-comptes.md`).
- Paramètres du bassin (écran Météo) : « à renseigner » tant que vides, saisis par l'administratrice ou le pilotage (`parametrer_bassin`) avec source, historique jamais réécrit.
- Commentaires d'analyse : affichés sur Vue d'ensemble, Résultats, Efficacité ; à valider visibles de admin, pilotage, prestataire ; diffusion « Sans SOLREM » par défaut (décisions du 09/12/2026).
- Contrat (décisions du 09/12/2026, `/contrat`) : visible de l'administratrice, du pilotage et des comptes SOLREM, jamais des opérateurs terrain PENA ni des comptes en lecture. Situation : dépôt SOLREM (PDF) → avis de l'administratrice → décision finale du pilotage PENA (bon à payer) ; motif obligatoire si réserve ou refus ; aucune étape ne se modifie ; « Historique du circuit » jamais réécrit. L'administratrice ne décide pas du bon à payer. Le contrat (postes, jalons, engagements) ne se modifie que dans Airtable, par l'administratrice.
- L'app propose un débit, elle ne commande pas les pompes.
- Prévision de pluie J+1 à J+3 : API publique Météo-France, ARPEGE (décision du 16/12/2026, `src/lib/meteofrance.ts`, `docs/phase1-meteo.md`). `METEOFRANCE_APPLICATION_ID` ou `METEOFRANCE_CLIENT_ID` + `METEOFRANCE_CLIENT_SECRET` (jeton OAuth2 automatique), ou `METEOFRANCE_API_KEY`, côté serveur seulement ; sans clé ou en erreur, l'écran le dit, jamais de valeur supposée.
- Recirculations (début), pannes et voyants d'alarme au rouge : ajoutés au journal d'exploitation. Liaison avec l'app de suivi PENA **dans les deux sens, avec validation** (décision du 10/12/2026, `src/lib/airtable/suivi.ts`, `src/lib/suivi-reprise.ts`) : ces événements sont proposés dans ses « Entrées à valider » (jamais directement dans son journal), sans nom de personne ; en retour, l'administratrice seule (`reprendre_suivi`) voit les comptes rendus du sujet SOLREM des 30 derniers jours sur l'écran Exploitation et choisit ce qu'elle reprend au journal, après en avoir retiré les noms et ce qui relève du dossier ICPE (SOLREM voit le journal). Date et source relues côté serveur ; pas de boucle (un envoi du rejet 2 ne revient pas). Jeton distinct `SUIVI_AIRTABLE_PAT` (lecture et écriture, base du suivi seulement).

## Points d'attention

- `findUtilisateurByEmail` (`src/lib/airtable/utilisateurs.ts`) renvoie `null` tant que la table UTILISATEURS n'est pas créée et branchée : personne ne peut se connecter (refus par défaut).
- Toute requête Airtable doit inclure `returnFieldsByFieldId=true` et adresser les champs par ID (voir `pena-suivi-app`, `src/lib/airtable/client.ts`).

## Sources

- Base Airtable `appn5Gtbi8ZiiSiLX` : voir `docs/airtable-schema.md`.
- Réglementation : `docs/reglementation.md`.
- Maquettes : `maquettes/*.dc.html`.
