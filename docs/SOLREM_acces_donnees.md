# SOLREM – Accès aux données de la station de traitement (PENA Métaux)

Affaire SOLREM **SRM 2604128** – PENA Métaux, Mérignac. Document établi le 08/12/2026.
Usage : point d'entrée pour toute application ou session Claude qui doit récupérer les données de suivi publiées par SOLREM.
Confidentiel : aucun identifiant ni mot de passe n'est consigné ici.

---

## 1. Source : dossier partagé SOLREM (SharePoint)

| Élément | Valeur |
|---|---|
| Lien de partage | [DOSSIER PARTAGE](https://idraenvironnement13.sharepoint.com/:f:/r/sites/SolRem/Documents%20partages/8_R%C3%A9alisations/33_SRM%202604128%20-%20PENA%20METAUX%20-%20M%C3%A9rignac/08.%20Suivi%20chantier/DOSSIER%20PARTAGE?d=we1ce178717854e05b874c926dee5ccaa&csf=1&web=1&e=DBoIfp) |
| Locataire Microsoft 365 | `idraenvironnement13.sharepoint.com` (organisation affichée : **ARTESA**) |
| Site / bibliothèque | `SolRem` / `Documents partagés` |
| Chemin | `8_Réalisations/33_SRM 2604128 - PENA METAUX - Mérignac/08. Suivi chantier/DOSSIER PARTAGE` |
| Compte d'accès | christel.lacome@cdl-expertises.com, en **invitée** (lecture) |

**Limite :** le connecteur Microsoft 365 de Claude ne voit que le locataire CDL Expertises. Il ne peut pas lire ce dossier, hébergé chez un autre locataire.

## 2. Accès retenu : synchronisation OneDrive sur le Mac

| Élément | Valeur |
|---|---|
| Mise en place | 08/12/2026, bouton « Synchroniser » du dossier SharePoint |
| Chemin local (MacBook Air) | `/Users/christel/Library/CloudStorage/OneDrive-ARTESA–SolRem-DOSSIERPARTAGE` |
| Nom dans le Finder | « OneDrive - ARTESA – SolRem - DOSSIER PARTAGE » |
| Mise à jour | automatique à chaque dépôt de SOLREM |

Points d'attention :
- Le tiret entre « ARTESA » et « SolRem » est un **tiret demi-cadratin (–)**, pas un trait d'union. Un chemin retapé avec « - » échoue.
- Les fichiers sont **« en ligne uniquement »** par défaut (icône nuage) : ils se téléchargent à la première lecture. Pour les garder en local : clic droit sur le dossier, « Toujours conserver sur cet appareil ».
- Pour Claude (session reliée au Mac) : demander l'accès à **ce seul dossier** (`device_request_folder_access`), puis lister et lire les fichiers. Ne pas demander l'accès à tout `~/Library/CloudStorage`, qui contient aussi les autres espaces OneDrive.

## 3. Copie dans le OneDrive CDL Expertises

Une copie manuelle (téléchargement du 08/12/2026) se trouve dans :
`1_MISSIONS/Conseil/PENA Métaux/03_Eaux_Rejets_aqueux/SOLREM/OneDrive_1_08-12-2026/`
Elle est lisible par le connecteur Microsoft 365, mais **n'est pas mise à jour automatiquement**. La source de référence reste le dossier synchronisé (§ 2).

## 4. Contenu du dossier (état au 08/12/2026)

```
DOSSIER PARTAGE/
├── SRM_2604128_Suivi_regimes_fonctionnement.xlsx
└── CERTIFICATS ANALYSES/
    ├── REJET 1 10m³ h/        26E207184 – rapport PDF + « Synthese XLS … .xls »
    ├── REJET 2 10 m³h/        26E207178
    ├── REJET 3 15 m³h/        26E209155
    ├── REJET 4 15 m³h/        26E209153
    ├── REJET 5 - 20 m³h/      26E212043
    ├── REJET 6 - 20 m³h/      26E212196
    └── REJET 7 - 25 m³h/      26E212985
```

**Classeur `SRM_2604128_Suivi_regimes_fonctionnement.xlsx`** (tenu par V. Lorcet) :
- `ETUDE DES EAUX` : caractérisation des eaux brutes du bassin, des métaux dissous et du fond du décanteur.
- `Pilotage` : paliers de débit (Q1 10 m³/h → Q6 35 m³/h), VLE 2027, tableau de synthèse par prélèvement (niveau du bassin, volumes, pluie, pH, MES, conductivité, métaux bruts et traités).
- `Q1` à `Q4` : fiches d'analyse par palier de débit.

**Rapports Eurofins** (laboratoire de Saverne, accréditation COFRAC 1-1488) : 2 échantillons par rapport, l'eau traitée (« rejet n ») et l'eau brute (« Eaux brutes n »). Paramètres : pH, conductivité, MES, Cd, Cu, Ni, Pb, Zn.

## 5. Règles de lecture des données

- **Unités :** rejets 1 à 4 en **mg/L** (limite de quantification de 0,01 mg/L = 10 µg/L) ; à partir du rejet 5, en **µg/L** (LQ Cd 0,4 ; Ni 4). Tout convertir en µg/L avant comparaison aux VLE.
- **Valeurs « < LQ » :** les conserver comme « inférieur à LQ ». Ne jamais les remplacer par 0. Si la LQ est supérieure à la VLE (Cd, rejets 1 à 4), le résultat ne permet pas de conclure.
- **Réserves Eurofins :** le symbole ▲ indique un retrait d'accréditation, le symbole # un délai de mise en analyse dépassé. Les reporter avec le résultat.
- **VLE 2027 de référence (µg/L) :** Cd 1 · Cu 11 · Ni 44 · Pb 13 · Zn 85 ; MES 35 mg/L ; pH ≤ 8,5 (valeur du tableau SOLREM, à confirmer dans l'arrêté).
- **Calculs du classeur SOLREM :** les conformités en flux et les abattements du classeur ne sont pas fiables (débit journalier variable d'une analyse à l'autre, flux de MES divisés par 1 000 sur Q3-Q4, valeurs < LQ mises à 0). Recalculer à partir des rapports Eurofins. Les VLE en flux du classeur correspondent à la VLE en concentration × 1 012 m³/j (volume de référence annoncé par SOLREM).

## 6. Liens avec l'application de suivi PENA

| Élément | Valeur |
|---|---|
| Application | https://suivi-pena.srv1102696.hstgr.cloud |
| Sujet | « Mise en place station de traitement SOLREM » – `recKdQLQpAvUQZlJv` ([fiche](https://suivi-pena.srv1102696.hstgr.cloud/taches/recKdQLQpAvUQZlJv)) |
| Base Airtable | `app6sehe4hMHO1NXe` – table TÂCHES `tbl08JtLokfU4MA9U`, JOURNAL DES ACTIONS `tbleeo7rGuwrh01J3` |
| Synthèse des essais 10 → 25 m³/h | « SOLREM_Synthese_essais_10-25m3h_2026-12-08.docx », dans ce même dossier |

Le lien du dossier partagé est consigné au journal du sujet SOLREM (entrée du 08/12/2026).

## 7. Autres voies étudiées (non retenues)

- **Power Automate** (copie automatique vers le OneDrive CDL) : la connexion SharePoint passe par le locataire CDL Expertises. L'accès en invitée à un autre locataire est incertain.
- **API Microsoft Graph** : il faudrait une inscription d'application dans le locataire SOLREM/ARTESA, ce qui n'est pas envisageable.
- **Téléchargement manuel (.zip)** : possible en secours, sans mise à jour automatique.
