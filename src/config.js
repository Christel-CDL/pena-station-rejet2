// Configuration lue dans l'environnement. Aucun secret n'est écrit dans le code.

export function lireConfig(env = process.env) {
  const secret = env.SESSION_SECRET ?? '';
  if (secret.length < 32) {
    throw new Error('SESSION_SECRET absent ou trop court (32 caractères minimum).');
  }
  return {
    port: Number(env.PORT ?? 3000),
    sessionSecret: secret,
    sessionHeures: Number(env.SESSION_HEURES ?? 12),
    cookieSecure: env.COOKIE_SECURE !== 'false',
    usersFile: env.USERS_FILE ?? 'data/users.json',
  };
}
