// Runs in the isolated frame, before the code of the extension: the only link between it and the page.
(() => {
  const root = document.documentElement;
  const send = (message) => parent.postMessage(message, '*');
  const text = (e) => String(e?.message ?? e);
  // The policy of the frame does not cover WebRTC in all browsers.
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
    // A redraw put off to the next frame, not a failure.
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
    /** `f` draws; it is called again at each new result, theme or width. */
    render(f) {
      draw = f;
      send({ kind: 'ready' });
      run();
    },
    /** The person has chosen a row, and perhaps one of its fields. */
    click: (row, field) => send({ kind: 'click', row: { ...row }, field }),
    /** Changes a token the dashboard author entrusted to the extension. */
    set: (name, value) => send({ kind: 'set', name, value }),
  });
})();
