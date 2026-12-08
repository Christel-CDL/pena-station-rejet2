// Création d'un compte (administratrice) :
//   npm run user:add -- --identifiant cdesforges --nom "Cédric Desforges" --organisation PENA --role pilotage [--fin-acces 2027-01-31]
// Le mot de passe est demandé sans écho (ou lu sur l'entrée standard si elle n'est pas un terminal).

import { parseArgs } from 'node:util';
import { createInterface } from 'node:readline';
import { lireConfig } from '../config.js';
import { hacherMotDePasse } from '../auth.js';
import { chargerComptes, enregistrerComptes, creerCompte, valider } from '../users.js';

function lireMotDePasse() {
  return new Promise((resolve) => {
    const rl = createInterface({ input: process.stdin, output: process.stdout, terminal: process.stdin.isTTY });
    if (process.stdin.isTTY) {
      rl._writeToOutput = () => {}; // masque la saisie
      process.stdout.write('Mot de passe : ');
    }
    rl.question('', (reponse) => {
      if (process.stdin.isTTY) process.stdout.write('\n');
      rl.close();
      resolve(reponse);
    });
  });
}

const { values } = parseArgs({
  options: {
    identifiant: { type: 'string' },
    nom: { type: 'string' },
    organisation: { type: 'string', default: '' },
    role: { type: 'string' },
    'fin-acces': { type: 'string' },
  },
});

const compte = {
  identifiant: values.identifiant?.trim().toLowerCase(),
  nom: values.nom?.trim(),
  organisation: values.organisation,
  role: values.role,
  finAcces: values['fin-acces'] ?? null,
};
const erreurs = valider(compte);
if (erreurs.length) {
  console.error(erreurs.join('\n'));
  process.exit(1);
}

const config = lireConfig();
const comptes = await chargerComptes(config.usersFile);
if (comptes.some((c) => c.identifiant === compte.identifiant)) {
  console.error('Cet identifiant existe déjà.');
  process.exit(1);
}
const motDePasse = await lireMotDePasse();
if (motDePasse.length < 12) {
  console.error('Mot de passe : 12 caractères minimum.');
  process.exit(1);
}
comptes.push(creerCompte({ ...compte, passwordHash: await hacherMotDePasse(motDePasse) }));
await enregistrerComptes(config.usersFile, comptes);
console.log(`Compte créé : ${compte.identifiant} (${compte.role}).`);
