# Passation à Claude Code – Application « Station du rejet 2 » (PENA Métaux)

Rédigée le 08/12/2026 depuis Claude (session « PENA METAUX »), pour reprise du développement dans Claude Code.
Commanditaire : Christel LACOME, Expert Environnement & Bâtiment (CDL Expertises), conseil ICPE de PENA Métaux.

---

## 1. Objet

Construire une **application web dédiée** au pilotage de l'unité de traitement de finition du **rejet 2 (ex-BV4a)** du site PENA Métaux à Mérignac (ICPE, AP du 23/01/2023), exploitée par **SOLREM** (affaire SRM 2604128).

Elle sert à :
1. **PENA** : vérifier la conformité des eaux rejetées (concentration **et** flux) et piloter le débit de rejet ;
2. **SOLREM** : saisir sur le terrain les mesures in situ et les relevés à chaque passage, consulter son planning ;
3. **Christel** : administrer (comptes, seuils, corrections), suivre l'efficacité de la station, produire des exports.

Elle est **distincte** de l'application de suivi du dossier ICPE (`suivi-pena`), pour des raisons de droits (SOLREM ne doit rien voir du dossier ICPE), de nature des données (séries de mesures) et de durée de vie (outil remis à PENA). Le sujet SOLREM de l'app de suivi pointera vers cette application.

**Vocabulaire imposé :** dire « rejet 2 » (ou « rejet 2 (ex-BV4a) » la première fois), jamais « BV4a » seul.

## 2. Livrables déjà produits (dans ce dossier)

| Fichier | Contenu |
|---|---|
| `PASSATION.md` | Ce document |
| `CLAUDE.md` | Instructions de projet à placer à la racine du dépôt |
| `maquettes/` | Maquette V1 validée en direction : 9 écrans (fichiers `.dc.html`) + `canvas.json` |
| `docs/airtable-schema.md` | Base Airtable source : tables, champs, identifiants |
| `docs/reglementation.md` | Extraits de l'AP du 23/01/2023 utiles au calcul de conformité |
| `docs/regles-calcul.md` | Règles de calcul et d'affichage validées avec Christel |
| `docs/SOLREM_acces_donnees.md` | Accès au dossier partagé SOLREM (rapports Eurofins, classeur) |
| `docs/synthese-essais-solrem.md` | Analyse des essais 10 → 25 m³/h (17–25/11/2026) |

Maquette consultable en ligne (canvas Claude Design, privé) : https://claude.ai/artifact/EqbY4Ajonhr1SxzfJxM3XC
Dépôt GitHub (privé) : https://github.com/Christel-CDL/pena-station-rejet2
Copie de travail de ce dossier : OneDrive CDL Expertises, `CLAUDE/APPLICATIONS/PENA_Station_rejet2`.

## 3. Utilisateurs et droits

| Rôle | Personnes | Droits |
|---|---|---|
| Administratrice | Christel Lacome (CDL Expertises) | Tout : comptes, seuils, corrections de saisie, exports |
| Pilotage (PENA) | Cédric Desforges, Sylvie Recrosio | Tous les suivis, onglet Contrat (décision du bon à payer des situations), export Excel, alertes |
| Prestataire (SOLREM) | Victor Lorcet ou un remplaçant SOLREM | Saisie des passages et planification ; **consultation de tous les suivis** (résultats, efficacité, flux, exploitation, météo). Onglet Contrat en consultation et dépôt des situations mensuelles (comptes SOLREM seulement) ; pas d'exports |
| Lecture seule | à créer au besoin | Suivis sans Contrat ni export |

L'onglet **Contrat** (bordereau, situations, jalons, engagements) est visible de l'administratrice, du pilotage PENA et des comptes SOLREM ; ni des opérateurs terrain PENA (rôle prestataire, organisation « PENA Métaux ») ni des comptes en lecture (décision du 09/12/2026).

- L'administratrice **ajoute elle-même** des utilisateurs (écran Admin), avec une **date de fin d'accès facultative** (remplacements pendant les vacances).
- Chaque saisie est signée de son auteur et horodatée ; une correction par l'admin est tracée.

## 4. Écrans (voir `maquettes/`)

| Fichier | Écran | Utilisateur |
|---|---|---|
| `Main.dc.html` | Vue d'ensemble : état du rejet, dernière analyse, volume traité, prochain passage ; **tableau de conformité double (concentration + flux)** avec voyants (point vert = conforme, carré orange = non conforme) ; graphiques Cu et pH ; abattement ; passages ; journal | PENA, Christel |
| `Resultats.dc.html` | Courbes par paramètre avec seuils, tableau complet (réserves labo, < LQ) | PENA, Christel |
| `Efficacite.dc.html` | Abattement par paramètre et par palier de débit, entrée → sortie | PENA, Christel |
| `Flux.dc.html` | Flux du jour en % de la VLE flux, tableau des flux journaliers, règles de lecture | PENA, Christel |
| `Exploitation.dc.html` | Pluie / niveau du bassin / volumes, équipements, journal d'exploitation | PENA, Christel |
| `Passages.dc.html` | Calendrier des passages, règles, intervenants, alertes | PENA, Christel, SOLREM (son planning) |
| `Meteo.dc.html` | Prévision → volume ruisselé → remplissage → **débit conseillé** (phase 3) | PENA, Christel |
| `Saisie.dc.html` | Formulaire mobile de passage (in situ entrée/sortie, index compteur, débit, niveau, échantillons, observations, photo) | SOLREM |
| `Admin.dc.html` | Comptes, rôles, invitations, dates de fin d'accès | Christel |
| `Contrat.dc.html` | Montant commandé, facturé, reste à facturer ; postes du bordereau ; situations ; jalons et retards | PENA, Christel |

Conventions validées le 08/12/2026 :
- **Les prélèvements sont repérés par leur date** (jamais « Rejet n » ni « Rn ») ; deux prélèvements le même jour : « 19/11 n°1 », « 19/11 n°2 ». Les graphiques ont la date en abscisse : ce sont des analyses ponctuelles.
- Résultats (décision du 09/12/2026) : titre « Résultats analytiques au point de rejet » ; courbes permanentes pH, conductivité | DCO, MES | métaux totaux, cuivre | zinc, plomb | nickel, cadmium, puis une courbe au choix parmi les paramètres de l'arrêté ; explications longues en fenêtre ; tableau « Eaux traitées » limité aux valeurs tracées (dépassement = valeur en rouge gras), tableau complet en fenêtre « Toutes les analyses ». Depuis le 09/12/2026, les campagnes LPL de 2026 en sortie du décanteur lamellaire (13/01, 04/02, 10/03, 09/04, 04/05, 01/06) y figurent comme référence « avant finition » : dates jj/mm seules, carrés gris sur le même axe chronologique que les eaux traitées (légende « Avant finition (sortie décanteur) » ; regroupement à gauche abandonné le 09/12/2026 : toutes les courbes ont les mêmes abscisses, sans point quand le paramètre n'est pas analysé), lignes sur fond beige dans les tableaux (le suffixe « déc. », lu « décembre », est abandonné le 09/12/2026) ; le tableau « Toutes les analyses » montre tous les paramètres de l'AP, « non analysé » le cas échéant, et les deux sommes de métaux totaux ; la période « Depuis janvier 2026 » remplace « Tout ». Les 14 prélèvements SOLREM et leurs 112 résultats ont été renommés par date (« AAAA-MM-JJ[ n°k] SOLREM … ») ; 19/11 n°1 = rapport 26E209153, 19/11 n°2 = 26E209155.
- Tableau « Tous les résultats » : date en première colonne et **interrupteur « Rejet au milieu »** (oui / non) par prélèvement, saisi par SOLREM, corrigeable par l'admin ; il conditionne le flux rejeté.
- **Séparer les règles réglementaires** (fixes, citées avec leur article) **des commentaires d'analyse** (évolutifs, encadrés à part, signés : auteur, date, statut « à valider » / « validé »). Seule l'administratrice crée ou valide un commentaire.
- **Passages** : planification (date, créneau, intervenant, motif, répétition sur les jours de pluie) par SOLREM ou l'admin ; rappel la veille ; confirmation sur place par l'enregistrement de la saisie mobile (statut « Réalisé » horodaté) ; à 18 h, un passage prévu sans saisie devient « Non réalisé » avec alerte ; saisie d'un passage imprévu possible.

Les `.dc.html` sont des fichiers du format « Design canvas » de Claude : HTML statique + un petit script `Component`. Ils servent de **référence visuelle et de contenu**, pas de code à réutiliser tel quel. Palette : fond #F4F5F2, en-tête #13302D, accent #0B5E5A, conforme #1F8A4C (rond), non conforme #C2410C (carré), polices Inter + Space Grotesk.

## 5. Architecture proposée (à confirmer en phase 0)

- **Même pile technique et même hébergement que l'app `suivi-pena`** (VPS Hostinger `srv1102696.hstgr.cloud`, sous-domaine du type `station-pena.…`). Lire d'abord le dépôt de `suivi-pena` pour reprendre ses conventions (auth, déploiement, accès Airtable).
- **Source de données V1 : la base Airtable `appn5Gtbi8ZiiSiLX`** (voir `docs/airtable-schema.md`). Les tables `RELEVÉS D'EXPLOITATION`, `MÉTÉO`, `JOURNAL`, `PLANNING`, `ÉQUIPEMENTS` existent déjà et couvrent la saisie terrain et l'exploitation. Ajouter une table `PASSAGES` (planning SOLREM) et une table `UTILISATEURS` si l'auth n'est pas gérée ailleurs.
- **Clé API Airtable côté serveur uniquement**, jamais dans le front. Jeton à portée minimale (cette base).
- **Phase 2 (mi-janvier 2027, en attente)** : mesures en continu (sondes pH/MES/conductivité, débitmètres, niveau, pluviomètre, automate). Protocole de l'automate **non connu** (Christel a demandé d'attendre). Prévoir une base séries temporelles sur le serveur (PostgreSQL/TimescaleDB ou InfluxDB) ; Airtable ne garde que labo, événements, agrégats journaliers (limites de volume et de débit d'API).
- **Phase 3** : prévisions météo (Météo-France AROME ou Open-Meteo) et débit conseillé. **L'app propose, l'opérateur valide** ; la commande et les sécurités restent dans l'automate SOLREM. Pas de commande directe des pompes depuis le web.

## 5 bis. Intégration des rapports d'analyse (proposé le 08/12/2026, à valider par Christel)

**Situation actuelle : rien n'est automatique.** Les résultats Eurofins des essais SOLREM et l'historique LPL ont été saisis dans Airtable par Claude, à la demande. Le dossier partagé SOLREM est hébergé chez un autre locataire Microsoft 365 (ARTESA) ; il est synchronisé sur le Mac de Christel mais **le serveur de l'application ne peut pas le lire**.

**Principe retenu : un point de dépôt unique dans l'application** (écran « Déposer un rapport », accessible aux rôles prestataire, pilotage et admin).

| Source | Qui dépose | Format attendu | Traitement |
|---|---|---|---|
| Essais SOLREM – Eurofins | SOLREM (V. Lorcet), après chaque rapport | XLS « Synthèse » Eurofins + PDF | Lecture automatique du XLS (n° de dossier, date, échantillons eaux brutes / traitées, paramètres, LQ, réserves ▲ #) |
| Autosurveillance PENA – LPL (24 h asservi au débit) | PENA (C. Desforges ou S. Recrosio) ou Christel | Bulletin LPL (PDF) + fichier de suivi LPL (XLS) | Lecture du XLS LPL ; PDF conservé comme pièce justificative |
| Contrôle inopiné / autre laboratoire | Christel | PDF | Saisie assistée (formulaire prérempli) |

Règles :
- Chaque dépôt crée un **PRÉLÈVEMENT « à valider »** et ses **RÉSULTATS** ; rien n'entre dans les tableaux de bord ni dans les calculs de conformité avant la **validation par Christel** (case « Validé CDL »), après contrôle des valeurs lues (affichage côte à côte du PDF et des valeurs extraites).
- Détection des doublons (n° de dossier laboratoire déjà présent).
- Valeurs < LQ, unités mg/L ou µg/L, réserves d'accréditation : conservées telles quelles.
- Le PDF d'origine est stocké et lié au prélèvement (preuve pour la DREAL).
- Notification à PENA et à Christel à chaque nouveau dépôt ; alerte immédiate si une valeur dépasse une VLE.
- **Fait le 09/12/2026** : onglet « Validation » (administratrice) listant les prélèvements du rejet 2 non validés, comparés au référentiel applicable à leur date ; case de contrôle obligatoire ; à la validation, e-mail en cas de dépassement de VLE (concentration et/ou flux) ou d'hydrocarbures ≥ 70 % de la VLE (`src/lib/validation.ts`, `src/app/validation/`). Restent : dépôt et lecture des XLS Eurofins et LPL (fichiers exemples nécessaires), stockage du PDF, détection des doublons.
- **Fait le 09/12/2026** : onglet « Déposer un rapport » (`deposer_rapport` : admin, pilotage, prestataire ; `src/app/deposer/`, règles dans `src/lib/depot-rapport.ts`). Le PDF du laboratoire (5 Mo au plus, contrôlé comme PDF) est joint au prélèvement (champ « Rapport (PDF) ») ; les valeurs sont **recopiées depuis le rapport** (saisie assistée : « 105 » en µg/L, « <5 » conservé « < LQ » avec la LQ, jamais 0 ; conversion µg/L → mg/L faite par l'app, texte d'origine gardé dans « Valeur rapportée »). Doublon refusé si même n° de dossier (espaces et casse ignorés) **ou** même date + point + laboratoire, sur tout le rejet 2, validé ou non. Le prélèvement est créé « à valider » avec « Déposé par » / « Déposé le » ; l'administratrice et le pilotage sont prévenus par e-mail ; l'onglet Validation affiche le lien vers le PDF. **La lecture automatique des XLS (Eurofins, LPL) reste à faire** : le classeur reçu le 09/12/2026 est la compilation des résultats tenue par PENA (2016-2026), pas un fichier du laboratoire.
- **Fait le 10/12/2026** : lecture automatique du **PDF** au dépôt (les rapports Eurofins et LPL sont des PDF texte : pas d'OCR). Le texte est extrait côté serveur (`unpdf`, `src/lib/lecture-pdf.ts`), lu par `src/lib/lecture-rapport.ts` (testé sur les rapports Eurofins 26E218321 et 26E218777 et LPL 1257669, fixtures anonymisées dans `src/lib/__fixtures__/lecture/`), et le formulaire est prérempli échantillon par échantillon (Eurofins : eaux traitées et eaux brutes sous un même n° de dossier, déposées l'une après l'autre sans rejoindre le PDF). La lecture propose, l'utilisateur vérifie, le prélèvement reste « à valider ». Réserves ▲ # conservées dans « Valeur rapportée » ; doublon = même n° de dossier **au même point**, ou même date + point + laboratoire ; prélèvements SOLREM nommés « AAAA-MM-JJ SOLREM n m³/h eaux traitées / eaux brutes ». Aucun nom de personne n'est repris du rapport. Un PDF scanné ou d'un autre laboratoire n'est pas lu : saisie à la main.
- Option ultérieure : adresse mail dédiée de réception (le laboratoire ou SOLREM y envoie le rapport, l'import est identique).

À fournir pour développer les lecteurs : un exemple de fichier XLS Eurofins (disponible dans le dossier SOLREM) et un exemple de fichier XLS LPL (à demander à PENA ou au laboratoire).

## 6. Plan de travail

| Phase | Échéance | Contenu |
|---|---|---|
| 0 | semaine 50 | Lire `suivi-pena`, valider la pile, créer le squelette, auth et rôles |
| 1 | avant le 01/01/2027 | Tableau de bord (écrans Main, Résultats, Efficacité, Flux, Exploitation, Passages), formulaire de saisie mobile, admin. Données Airtable. Écran « Déposer un rapport » avec lecture des XLS Eurofins et LPL et file de validation (voir § 5 bis). Export PDF mensuel |
| 2 | à la pose de la cuve (S2-S3 janvier 2027) | Connexion de l'automate, séries temporelles, alertes de dépassement |
| 3 | après asservissement des pompes | Écran Météo et débit |

## 7. État des données au 09/12/2026

- **Essais SOLREM** : 7 rejets Eurofins (17 → 25/11), eaux brutes + traitées, saisis dans `PRÉLÈVEMENTS` / `RÉSULTATS` (cadre « Suivi des performances SOLREM »). Rejets 1 à 5 recirculés (mise en route, pas de rejet au milieu).
- **Autosurveillance PENA (LPL, 24 h asservi au débit)** : 16 campagnes 2025-2026 (point « Sortie décanteur (avant unité de finition) » pour 2026 ; les 11 campagnes de 2025, antérieures à la pose du décanteur lamellaire fin 2025, au point « Rejet 2 sans traitement (avant décanteur) »), désormais complètes pour tous les paramètres de l'AP présents dans le classeur historique. Rien après le 01/06/2026 ; **le prélèvement 24 h de novembre 2026 est attendu** et sera ajouté.
  - Contrôle du 09/12/2026 contre la compilation PENA (classeur historique BV1-BV4 2016-2026, onglet BV4, année 2026 seule) : les 5 campagnes 2026 (02/04, 10/03, 09/04, 04/05, 01/06) étaient déjà dans Airtable avec des valeurs identiques ; **aucun ajout, pas de doublon créé**.
  - **Campagne du 13/01/2026 ajoutée le 09/12/2026** (rapport LPL « Décanteur BV4 - 2601 v2 », PDF du 30/01/2026, absente du classeur) : sortie décanteur (n° 1235989) et entrée décanteur (n° 1235988) rattachée au point « Bassin (eaux brutes) », car l'entrée du décanteur est le point d'eaux brutes de SOLREM (Christel, 09/12/2026) ; validés ; indice phénols, fluorures, AOX et micropolluants de l'AP saisis le 09/12/2026 (contrôle sur le PDF le 10/12/2026 : phénols 0,016 / 0,017 mg/L, fluorures < 0,1 mg/L, AOX 150 / 92,5 µg/L, entrée / sortie).
- **Seuils** : référentiels « VLE en vigueur » (jusqu'au 31/12/2026), « VLE au 01/01/2027 », « Proposition Antea vA » (non validée). Les 40 seuils réglementaires (concentration et flux, 20 paramètres × 2 référentiels) ont été **vérifiés et alignés sur le PDF de l'AP le 08/12/2026** (statut « Vérifié sur le document d'origine »). pH 5,5–8,5 : règle ICPE retenue par Christel.
- **Limite connue** : la précision d'affichage des champs rollup/formule Airtable ne se règle pas par l'API (des 0 apparaissent) ; l'app doit formater elle-même.

## 8. Points ouverts

- Pile technique et dépôt de `suivi-pena` à confirmer.
- **Fait le 09/12/2026** : les 15 paramètres de l'AP qui manquaient (AOX, indice phénols, ion fluorure, dichlorométhane, nonylphénols, anthracène, benzo(a)pyrène, 5 HAP, PCB, BDE, TBT, PFOS, PFOA) sont créés avec leurs VLE en vigueur et au 01/01/2027, lues sur le PDF de l'AP (p. 5 à 7) ; PFOA : surveillance semestrielle sans VLE. Cobalt et argent créés le 09/12/2026 avec les valeurs LPL du 13/01/2026 (sortie et eaux brutes) et du 04/02/2026 (classeur). Fer seul créé le même jour (mêmes campagnes) : la seconde somme « Métaux totaux (Mn+Fe+Co+Ni+Cu+Zn+Ag+Pb) » est calculée et tracée sur l'écran Résultats, après le cadmium.
- **Laboratoire LPL (décision du 09/12/2026)** : pas de courrier à LPL (limites de quantification BaP et TBT, liste des PCB, norme de flux AOX) tant que les nouvelles VLE demandées ne sont pas validées. Si LPL n'abaisse pas ses LQ ensuite, c'est que ce n'est pas techniquement possible.
- **Campagnes LPL de 2025 (indication de Christel, 09/12/2026)** : le décanteur lamellaire a été installé fin 2025 ; les 11 campagnes de 2025 sont donc rattachées au point « Rejet 2 sans traitement (avant décanteur) » et ne doivent pas être lues comme une performance du décanteur.
- Lecture automatique des XLS Eurofins et LPL : fichiers exemples du laboratoire à fournir.
- Protocole de l'automate SOLREM (phase 2), en attente.
- Paramètres du bassin (phase 3) : surface 2,408 ha, coefficient de ruissellement 0,9 (ANTEA), capacité 1 480 m³ (plan), hauteur maximale 280 cm, saisis le 09/12/2026 . Les « seuils de vidange » (boues, hydrocarbures) ont été retirés le 10/12/2026 : ils n'existent pas ; le relevé de passage porte à la place l'état des voyants du coffret d'alarme du décanteur (vert / rouge).
- Devenir des prélèvements SOLREM des 24 et 25/11/2026 : « Rejeté au milieu » par défaut ; Christel vérifie si SOLREM a indiqué une recirculation (09/12/2026).
- Eaux brutes SOLREM du 19/11/2026 (n°1 et n°2) : validées, appariées à la sortie du même rapport (26E209153, 26E209155) dans l'abattement de l'écran Efficacité (vérifié le 10/12/2026).
- Voyants d'alarme du décanteur lamellaire (boues, hydrocarbures) et pluie au pluviomètre manuel : relevés à chaque passage (décision du 10/12/2026, rapport de constats CS26-016). Pas de seuil de vidange.
- **Décisions du 09/12/2026 (à réaliser)** :
  - **Onglet Contrat** (**fait le 09/12/2026** : `/contrat`, `src/lib/contrat.ts`, `src/app/contrat/` ; 9 champs ajoutés à SITUATIONS, voir `docs/airtable-schema.md`) : le contrat lie PENA et SOLREM ; les deux parties le consultent (admin, pilotage, prestataire de l'organisation SOLREM). Les opérateurs terrain PENA (prestataire « PENA Métaux ») et les comptes en lecture ne le voient pas. Seule l'administratrice modifie le contrat. SOLREM y dépose en fin de mois ses demandes de validation de situation avant facturation (jusqu'ici par courriel) ; circuit : dépôt SOLREM → avis de l'administratrice → décision finale du pilotage PENA (payeur), motif obligatoire en cas de refus, historique jamais réécrit. **Reporting SOLREM intersituation (fait le 17/12/2026, `docs/reporting-solrem.md`)** : au dépôt, détail par poste et bilan de la période depuis la situation précédente, confirmé par SOLREM (ou corrigé, nouvelle version), contrôles de cohérence automatiques, puis avis CDL et décision PENA ; table REPORTINGS créée.
  - **Export PDF mensuel** : destiné à l'inspection (bilan d'autosurveillance) ; règles réglementaires sourcées et commentaires validés seulement ; généré par l'administratrice. **Fait le 09/12/2026** : onglet « Bilan mensuel » (`/bilan`, permission `exporter_bilan`, administratrice seule ; modèle `src/lib/bilan-mensuel.ts`). Mois au choix (par défaut le dernier mois complet) ; prélèvements validés du rejet 2 (sortie de l'unité et sortie du décanteur), conformité concentration et flux, paramètres de l'arrêté non analysés, journal d'exploitation, règles et VLE appliquées avec leur source, commentaires validés du mois. Référentiel : celui applicable au mois (jamais la proposition Antea). Le PDF est produit par le navigateur (« Enregistrer au format PDF », A4 paysage).
  - **Efficacité et Flux** : les campagnes LPL 2026 en sortie du décanteur y figurent en référence « avant finition » (abattement du décanteur seul comparé à décanteur + finition ; points avant finition hors conformité de l'unité) **Fait le 09/12/2026** : Efficacité — barres grises « décanteur seul » (13/01, seule campagne avec analyse de l'entrée du décanteur) à côté des barres de l'unité, tableau « Référence avant finition » et haltères entrée → sortie ; les autres campagnes, sans entrée analysée, sont listées. Flux — graphique séparé « Référence avant finition » (barres grises) et lignes beiges en tête du tableau, flux calculé avec le volume mesuré sur 24 h, sans débit conseillé.
  - **Devenir des prélèvements (Christel, 09/12/2026)** : quand il y a analyse, il y a rejet par défaut (dont les premiers prélèvements à pH non conforme). Les 7 prélèvements d'eaux traitées sont « Rejeté au milieu » dans Airtable ; un rapport d'eaux traitées déposé dans l'app est désormais créé « Rejeté au milieu », et le choix proposé par défaut dans Résultats est « Rejeté au milieu ».
  - **Niveau du bassin (Christel, 09/12/2026)** : le niveau relevé est la hauteur d'eau indiquée par SOLREM depuis la mise en place des sondes de niveau ; la conversion « hauteur utile − distance sous la bordure » est supprimée (fausse après vérification). Les relevés des 17, 18 et 19/11 ont été corrigés à 125 cm et les relevés manquants créés d'après le tableau SOLREM SRM 2604128 du 08/12/2026 (fusion du 09/12/2026) ; le second relevé du 18/11 est à 13:30 (confirmation SOLREM, 10/12/2026). Le graphique de hauteur d'eau est conservé (lecture d'une pige si elle est installée).

## 9. Règles de travail avec Christel

- Réponses professionnelles et argumentées, sources citées et vérifiées.
- **RGPD et confidentialité** : données PENA confidentielles ; aucune donnée personnelle hors nom, rôle, organisation ; pas de numéro de téléphone ni d'e-mail en dur dans le code ; journaux applicatifs sans données personnelles inutiles.
- Ne jamais remplacer une valeur < LQ par 0.
- Avant d'écrire dans l'app de suivi `suivi-pena`, récapituler et obtenir l'accord de Christel.
