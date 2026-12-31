// Questions asked in the page: the browser's own boxes name the server and speak
// the language of the browser, not the one chosen in urbex.
import { tr } from './i18n.js';

function open(message, value) {
  const el = (tag, props) => Object.assign(document.createElement(tag), props);
  const box = el('dialog', { className: 'ask' });
  const form = el('form', { method: 'dialog' });
  const label = el('label', { textContent: message });
  const input = value === undefined ? null : el('input', { value, autocomplete: 'off' });
  if (input) label.append(input);
  // Cancel is a plain button: Enter in the field must answer OK.
  const cancel = el('button', { type: 'button', textContent: tr('Cancel'), onclick: () => box.close() });
  const ok = el('button', { className: 'primary', textContent: tr('OK'), value: 'ok' });
  const actions = el('div', { className: 'ask-actions' });
  actions.append(cancel, ok);
  form.append(label, actions);
  box.append(form);
  document.body.append(box);
  return new Promise((resolve) => {
    // Going to another page answers no.
    const leave = () => box.close();
    window.addEventListener('hashchange', leave);
    box.addEventListener('close', () => {
      window.removeEventListener('hashchange', leave);
      box.remove();
      resolve(box.returnValue === 'ok' ? (input ? input.value : true) : null);
    });
    box.showModal();
    // Without a field, Enter must not confirm a deletion by reflex.
    (input ?? cancel).focus();
    input?.select();
  });
}

/** True if the person agrees. */
export const confirmed = async (message) => (await open(message)) === true;

/** What the person typed, or null if they gave up. */
export const typed = (message, value = '') => open(message, value);
