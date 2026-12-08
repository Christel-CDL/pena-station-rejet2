# pena-station-rejet2

Application de pilotage de l'unité de traitement de finition du rejet 2 (ex-BV4a) de PENA Métaux (Mérignac), exploitée par SOLREM.

- `PASSATION.md` : cahier de passation (objet, utilisateurs, écrans, architecture, plan, points ouverts)
- `CLAUDE.md` : règles de projet pour Claude Code ; `AGENTS.md` : avertissement Next.js
- `docs/` : réglementation, règles de calcul, schéma Airtable, accès aux données SOLREM, synthèse des essais, phase 0
- `maquettes/` : maquette V1 (fichiers Claude Design `.dc.html`)
- `deploy/` : projet Docker pour hPanel (Traefik sur le VPS)

## Démarrage local

```bash
npm ci
cp .env.example .env             # renseigner AUTH_SECRET (32 caractères minimum)
npm run dev
npm test && npm run lint && npm run build
```

Dépôt privé – données confidentielles.
