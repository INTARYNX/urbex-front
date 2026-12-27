// Surveille les déclenchements tant qu'un onglet du front est ouvert.
import { tr } from './i18n.js';
import * as splunk from './splunk.js';

const SEEN = 'alerts.seen';
const NOTIFIED = 'alerts.notified';

export const unseen = $state({ count: 0 });

const stored = (key) => {
  if (!localStorage.getItem(key)) localStorage.setItem(key, String(Date.now() / 1000));
  return Number(localStorage.getItem(key));
};

export function markSeen() {
  localStorage.setItem(SEEN, String(Date.now() / 1000));
  unseen.count = 0;
}

async function check(onopen) {
  const alerts = await splunk.listAlerts();
  const fired = await Promise.all(alerts.map(async (a) => ({ name: a.name, times: await splunk.firedAlerts(a.name) })));
  const seen = stored(SEEN);
  const notified = stored(NOTIFIED);
  unseen.count = fired.reduce((n, a) => n + a.times.filter((t) => t > seen).length, 0);
  // Une seule notification par alerte et par passage, même après plusieurs déclenchements.
  const fresh = fired.filter((a) => a.times[0] > notified);
  if (!fresh.length) return;
  localStorage.setItem(NOTIFIED, String(Math.max(...fresh.map((a) => a.times[0]))));
  if (globalThis.Notification?.permission !== 'granted') return;
  for (const a of fresh) {
    try {
      const notification = new Notification(tr('Alert: {name}', { name: a.name }), { body: tr('Triggered in Splunk.'), tag: a.name });
      notification.onclick = () => {
        window.focus();
        onopen();
      };
    } catch { /* certains navigateurs mobiles exigent un service worker : le compteur reste */ }
  }
}

/** Retourne la fonction d'arrêt. */
export function watchAlerts({ onopen, onexpired }) {
  const run = () => check(onopen).catch((e) => e instanceof splunk.Unauthorized && onexpired(e.message));
  run();
  const timer = setInterval(run, 30000);
  return () => clearInterval(timer);
}
