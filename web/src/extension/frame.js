// Une extension est une page HTML d'une application, montrée dans un cadre sans session ni réseau.
import { readFresh } from '../fresh.js';
import { staticFile } from '../simplexml/style.js';

/** « application.nom » ; un nom d'application peut avoir des points. */
export function extensionOf(id) {
  const [, app, name] = String(id ?? '').match(/^([\w-][\w.-]*)\.([\w-]+)$/) ?? [];
  return app ? { app, name, url: staticFile(app, `extensions/${name}.html`) } : null;
}

/** Texte de la page, `null` si l'application n'en a pas. */
export async function readExtension({ url }) {
  const res = await readFresh(url).catch(() => null);
  return res?.ok && /^text\/html/.test(res.headers.get('content-type') ?? '') ? res.text() : null;
}

export const COLORS = ['page', 'surface', 'ink', 'ink-soft', 'grid', 'axis', 'accent', 'critical', ...Array.from({ length: 8 }, (_, i) => `series-${i + 1}`)];

/** Page du cadre. Seuls les fichiers de l'application s'y chargent, et rien n'en sort. */
export function page(source, { url, origin, bridge, colors, lang = 'en' }) {
  const base = origin + url.replace(/[^/]*$/, '');
  const app = origin + url.split('/').slice(0, 5).join('/') + '/';
  const policy = [
    "default-src 'none'", `script-src 'unsafe-inline' 'unsafe-eval' ${app}`, `style-src 'unsafe-inline' ${app}`, `img-src data: blob: ${app}`,
    `font-src data: ${app}`, `media-src data: blob: ${app}`, 'worker-src blob:', "connect-src 'none'", "form-action 'none'", "base-uri 'none'", "webrtc 'block'",
  ].join('; ');
  const vars = Object.entries(colors).map(([k, v]) => `--${k}:${v}`).join(';');
  // La politique et le pont passent avant l'extension, dont les propres <html> et <head> sont ignorés.
  return `<!doctype html><html lang="${lang}"><head><meta charset="utf-8"><base href="${base}"><meta http-equiv="Content-Security-Policy" content="${policy}">`
    + `<style>:root{color-scheme:light dark;${vars}}*{box-sizing:border-box}body{margin:0;color:var(--ink);font:14px/1.45 system-ui,-apple-system,'Segoe UI',sans-serif}button,select,input{font:inherit}</style>`
    // Splunk Web fait commencer chaque fichier .js d'une application par un appel à `i18n_register`.
    + `<script>window.i18n_register=()=>{};</script><script>${bridge}</script></head><body>${source}`;
}

const short = (v, n = 300) => String(v ?? '').slice(0, n);
const scalar = (v) => (Array.isArray(v) ? v.map(String) : v === null || v === undefined ? undefined : String(v));

/**
 * Message du cadre, vérifié : son code n'est pas sûr. Une ligne ne garde que les champs du résultat,
 * et un jeton doit être de ceux que l'auteur a cités. `null` : à ignorer.
 */
export function readMessage(data, { fields, tokens }) {
  if (!data || typeof data !== 'object') return null;
  const { kind } = data;
  if (kind === 'ready' || kind === 'silent') return { kind };
  if (kind === 'error' || kind === 'blocked') return { kind, text: short(data.text) };
  if (kind === 'height') return Number.isFinite(data.value) ? { kind, value: Math.min(2000, Math.max(20, data.value)) } : null;
  if (kind === 'click' && data.row && typeof data.row === 'object') {
    const row = Object.fromEntries(fields.filter((f) => Object.hasOwn(data.row, f)).map((f) => [f, scalar(data.row[f])]).filter(([, v]) => v !== undefined));
    return Object.keys(row).length ? { kind, row, field: fields.includes(data.field) ? data.field : Object.keys(row)[0] } : null;
  }
  if (kind === 'set') return tokens.includes(data.name) ? { kind, name: data.name, value: scalar(data.value)?.toString() } : { kind: 'refused', text: short(data.name) };
  return null;
}
