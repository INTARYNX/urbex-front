// Pages livrées avec le front : nom → page lue, ou son erreur.
import { parse } from './page.js';

const files = import.meta.glob('./pages/*.upl', { query: '?raw', import: 'default', eager: true });
export const pages = Object.fromEntries(Object.entries(files).map(([path, source]) => {
  const name = path.match(/([^/]+)\.upl$/)[1];
  try { return [name, { source, ...parse(source) }]; } catch (e) { return [name, { source, error: e.message }]; }
}));
export const hasPage = (name) => Object.hasOwn(pages, name);
