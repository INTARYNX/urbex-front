// Droits d'une vue : ce que le formulaire de partage montre, et ce qu'il envoie.

/** Rôles proposés, ceux de la vue compris, et rôles cochés au départ. */
export function rights({ perms }, known) {
  const read = perms?.read ?? ['*'];
  // Les rôles qui écrivent d'office dans l'application de recherche de Splunk.
  const write = perms?.write ?? known.filter((r) => r === 'admin' || r === 'power');
  const roles = [...new Set([...known, ...read, ...write])].filter((r) => r !== '*').sort();
  return { roles, read, write };
}

/** Qui modifie doit aussi lire ; `*` vaut pour tous les rôles. */
export function permissions(read, write) {
  const all = (list) => (list.includes('*') ? ['*'] : [...new Set(list)].sort());
  return { read: all([...read, ...write]), write: all(write) };
}
