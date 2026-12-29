/**
 * Lit un fichier d'une application dans son état du moment. Splunk Web garde ces fichiers en mémoire, par
 * adresse, et rend l'ancien contenu même après une mise à jour : un paramètre qui change le fait relire.
 */
export const readFresh = (url) => fetch(`${url}${url.includes('?') ? '&' : '?'}_=${Math.floor(Date.now() / 60000)}`, { cache: 'no-cache' });
