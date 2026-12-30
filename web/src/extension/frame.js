// An extension is an HTML page of an application, shown in a frame with no session and no network.
import { readFresh } from '../fresh.js';
import { staticFile } from '../simplexml/style.js';

/** "application.name"; an application name may have dots. */
export function extensionOf(id) {
  const [, app, name] = String(id ?? '').match(/^([\w-][\w.-]*)\.([\w-]+)$/) ?? [];
  return app ? { app, name, url: staticFile(app, `extensions/${name}.html`) } : null;
}

/** Text of the page, `null` if the application has none. */
export async function readExtension({ url }) {
  const res = await readFresh(url).catch(() => null);
  return res?.ok && /^text\/html/.test(res.headers.get('content-type') ?? '') ? res.text() : null;
}

export const COLORS = ['page', 'surface', 'ink', 'ink-soft', 'grid', 'axis', 'accent', 'critical', ...Array.from({ length: 8 }, (_, i) => `series-${i + 1}`)];

/** Page of the frame. Only the files of the application load in it, and nothing gets out. */
export function page(source, { url, origin, bridge, colors, lang = 'en' }) {
  const base = origin + url.replace(/[^/]*$/, '');
  const app = origin + url.split('/').slice(0, 5).join('/') + '/';
  const policy = [
    "default-src 'none'", `script-src 'unsafe-inline' 'unsafe-eval' ${app}`, `style-src 'unsafe-inline' ${app}`, `img-src data: blob: ${app}`,
    `font-src data: ${app}`, `media-src data: blob: ${app}`, 'worker-src blob:', "connect-src 'none'", "form-action 'none'", "base-uri 'none'", "webrtc 'block'",
  ].join('; ');
  const vars = Object.entries(colors).map(([k, v]) => `--${k}:${v}`).join(';');
  // The policy and the bridge come before the extension, whose own <html> and <head> are ignored.
  return `<!doctype html><html lang="${lang}"><head><meta charset="utf-8"><base href="${base}"><meta http-equiv="Content-Security-Policy" content="${policy}">`
    + `<style>:root{color-scheme:light dark;${vars}}*{box-sizing:border-box}body{margin:0;color:var(--ink);font:14px/1.45 system-ui,-apple-system,'Segoe UI',sans-serif}button,select,input{font:inherit}</style>`
    // Splunk Web makes each .js file of an application start with a call to `i18n_register`.
    + `<script>window.i18n_register=()=>{};</script><script>${bridge}</script></head><body>${source}`;
}

const short = (v, n = 300) => String(v ?? '').slice(0, n);
const scalar = (v) => (Array.isArray(v) ? v.map(String) : v === null || v === undefined ? undefined : String(v));

/**
 * Message from the frame, checked: its code is not trusted. A row only keeps the fields of the result,
 * and a token must be one of those the author cited. `null`: to ignore.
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
