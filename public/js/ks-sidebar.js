// Explainer sidebar for the Pay from Checkout demos.
// Active only on pages whose <body> has data-sidebar='start' (fresh log) or data-sidebar='continue' (keeps the
// log across a redirect, used by the return pages). On every other page step() and tap() do nothing, so the
// shared payment modules can call them freely.
window.KS = window.KS || {};

KS.sidebar = (function () {
  const mode = document.body && document.body.dataset.sidebar;
  if (mode !== 'start' && mode !== 'continue') {
    return { step() {}, tap: () => (value) => value };
  }

  const LOG_KEY = 'ks-sidebar-log';
  const OPEN_KEY = 'ks-sidebar-open';
  let log = [];
  let list;

  try {
    log = mode === 'continue' ? JSON.parse(sessionStorage.getItem(LOG_KEY) || '[]') : [];
  } catch (e) {
    log = [];
  }

  function addItem(entry) {
    list.querySelectorAll('.current').forEach((el) => el.classList.remove('current'));
    const li = document.createElement('li');
    li.className = 'ks-sb-step current' + (entry.kind ? ' ' + entry.kind : '');
    const title = document.createElement('div');
    title.className = 'ks-sb-title';
    title.textContent = entry.title;
    const desc = document.createElement('p');
    desc.className = 'ks-sb-desc';
    desc.textContent = entry.description;
    const time = document.createElement('div');
    time.className = 'ks-sb-time';
    time.textContent = entry.time;
    li.append(title, desc, time);
    list.appendChild(li);
    li.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }

  // Adds a step to the sidebar. kind is optional: 'success' or 'error' colours the step.
  function step(title, description, kind) {
    const entry = { title, description, kind: kind || '', time: new Date().toLocaleTimeString() };
    log.push(entry);
    try {
      sessionStorage.setItem(LOG_KEY, JSON.stringify(log));
    } catch (e) {}
    addItem(entry);
  }

  // For promise chains: .then(KS.sidebar.tap('Title', 'Description')) logs a step and passes the value on.
  function tap(title, description, kind) {
    return (value) => {
      step(title, description, kind);
      return value;
    };
  }

  function build() {
    const panel = document.createElement('aside');
    panel.id = 'ks-sidebar';
    panel.setAttribute('aria-label', 'Payment flow explainer');
    const head = document.createElement('div');
    head.className = 'ks-sb-head';
    const heading = document.createElement('strong');
    heading.textContent = 'What’s happening';
    const close = document.createElement('button');
    close.type = 'button';
    close.className = 'btn-close';
    close.setAttribute('aria-label', 'Close side bar');
    head.append(heading, close);
    list = document.createElement('ol');
    list.className = 'ks-sb-list';
    panel.append(head, list);
    document.body.appendChild(panel);
    log.forEach(addItem);

    const toggle = document.getElementById('sidebar-toggle');
    const setOpen = (open) => {
      document.body.classList.toggle('ks-sb-open', open);
      if (toggle) toggle.setAttribute('aria-label', open ? 'Close side bar' : 'Open side bar');
      try {
        sessionStorage.setItem(OPEN_KEY, open ? '1' : '0');
      } catch (e) {}
    };
    close.addEventListener('click', () => setOpen(false));
    if (toggle) toggle.addEventListener('click', () => setOpen(!document.body.classList.contains('ks-sb-open')));
    let stored = null;
    try {
      stored = sessionStorage.getItem(OPEN_KEY);
    } catch (e) {}
    setOpen(stored !== '0');
  }

  build();

  // Return pages (after a redirect to Trustly or a local payment method) pick up the log and add one more step.
  const returnSteps = {
    '/payment-received': [
      'Customer returns to the merchant’s site',
      'Trustly sent the customer back to the return URL the server set when it created the payment context. Bank payments are not confirmed instantly, so the merchant shows a processing message and relies on Braintree webhooks (see the Webhooks page) for the final result.'
    ],
    '/order-received': [
      'Merchant shows the customer an order confirmation',
      'The customer approved the local payment and was sent to the order page. Local payments can take a short time to confirm, so the final status should come from a Braintree webhook.'
    ],
    '/cancel': [
      'Customer returns after a cancelled or failed payment',
      'The customer reached the cancel URL, so no payment was completed. The merchant can explain what happened and let them try again.',
      'error'
    ]
  };
  if (mode === 'continue' && returnSteps[window.location.pathname]) {
    step.apply(null, returnSteps[window.location.pathname]);
  }

  return { step, tap };
})();
