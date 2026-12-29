// Tourne dans le cadre isolé, avant le code de l'extension : le seul lien entre elle et la page.
(() => {
  const root = document.documentElement;
  const send = (message) => parent.postMessage(message, '*');
  const text = (e) => String(e?.message ?? e);
  // La politique du cadre ne couvre pas WebRTC dans tous les navigateurs.
  for (const k of ['RTCPeerConnection', 'webkitRTCPeerConnection', 'WebTransport']) delete window[k];

  let draw;
  let state;
  let width;
  function run() {
    if (!draw || !state) return;
    width = innerWidth;
    try {
      const done = draw(state);
      if (done?.catch) done.catch((e) => send({ kind: 'error', text: text(e) }));
    } catch (e) {
      send({ kind: 'error', text: text(e) });
    }
  }

  addEventListener('message', (event) => {
    if (event.source !== parent || !event.data?.state) return;
    state = event.data.state;
    for (const [k, v] of Object.entries(state.theme.colors)) root.style.setProperty(`--${k}`, v);
    run();
  });
  addEventListener('error', (event) => {
    const { target } = event;
    // Un redessin remis à l'image suivante, pas une panne.
    if (/^ResizeObserver loop/.test(event.message)) return;
    send({ kind: 'error', text: target === window ? event.message : `${target.src || target.href || target.tagName}` });
  }, true);
  addEventListener('unhandledrejection', (event) => send({ kind: 'error', text: text(event.reason) }));
  addEventListener('securitypolicyviolation', (event) => send({ kind: 'blocked', text: `${event.blockedURI} (${event.effectiveDirective})` }));

  addEventListener('load', () => {
    if (!draw) send({ kind: 'silent' });
    new ResizeObserver(() => {
      send({ kind: 'height', value: Math.ceil(document.body.getBoundingClientRect().height) });
      if (innerWidth !== width) run();
    }).observe(document.body);
  });

  window.urbex = Object.freeze({
    /** `f` dessine ; elle est rappelée à chaque nouveau résultat, thème ou largeur. */
    render(f) {
      draw = f;
      send({ kind: 'ready' });
      run();
    },
    /** La personne a choisi une ligne, et peut-être un de ses champs. */
    click: (row, field) => send({ kind: 'click', row: { ...row }, field }),
    /** Change un jeton que l'auteur du tableau a confié à l'extension. */
    set: (name, value) => send({ kind: 'set', name, value }),
  });
})();
