/**
 * Reads a file of an application in its current state. Splunk Web keeps these files in memory, by
 * address, and returns the old content even after an update: a parameter that changes makes it read again.
 */
export const readFresh = (url) => fetch(`${url}${url.includes('?') ? '&' : '?'}_=${Math.floor(Date.now() / 60000)}`, { cache: 'no-cache' });
