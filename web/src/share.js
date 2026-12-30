// Rights of a view: what the sharing form shows, and what it sends.

/** Roles offered, those of the view included, and roles ticked at the start. */
export function rights({ perms }, known) {
  // Splunk returns an empty list in the form [""].
  const listed = (list) => list?.filter(Boolean);
  const read = listed(perms?.read) ?? ['*'];
  // The roles that write by default in Splunk's search application.
  const write = listed(perms?.write) ?? known.filter((r) => r === 'admin' || r === 'power');
  const roles = [...new Set([...known, ...read, ...write])].filter((r) => r !== '*').sort();
  return { roles, read, write };
}

/** Who modifies must also read; `*` stands for all roles. */
export function permissions(read, write) {
  const all = (list) => (list.includes('*') ? ['*'] : [...new Set(list)].sort());
  return { read: all([...read, ...write]), write: all(write) };
}
