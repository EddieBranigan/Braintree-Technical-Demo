// Shows the latest Braintree webhook received by this app (polls /webhooks/events every few seconds).
// Used by the Local Payment Methods and Trustly pages.
window.KS = window.KS || {};

KS.webhookLatest = (function () {
  const POLL_MS = 3000;
  const explain = {
    local_payment_completed:
      'Braintree is telling the merchant’s server that the customer approved the payment. The webhook includes the payment ID and a payment method nonce, which the server can use to create the transaction even if the customer never returned to the site.',
    local_payment_funded: 'The funds for the local payment have been received and the transaction has settled.',
    local_payment_expired: 'The customer did not complete the payment in time, so it expired and no transaction will be created.',
    local_payment_reversed: 'The local payment was reversed after it completed.',
    default: 'Braintree sent a webhook notification to the merchant’s server. Webhooks are how a merchant learns about events that happen outside the customer’s browser session.'
  };

  const el = (tag, className, text) => {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
  };

  // Renders into the element matching selector. options.onUpdate(events) is called after every poll.
  function mount(selector, options) {
    const host = document.querySelector(selector);
    if (!host) return;
    const opts = Object.assign({ onUpdate() {} }, options);
    let baselineSet = false;
    let lastId = 0;
    let shownId = null;
    let detailsOpen = false;

    function render(latest) {
      host.replaceChildren();
      if (!latest) {
        host.append(el('div', 'alert alert-secondary mb-0', 'No webhooks received yet. This updates automatically.'));
        return;
      }
      const box = el('div', 'alert alert-info mb-0');
      const top = el('div', 'd-flex align-items-center gap-2 mb-1');
      top.append(
        el('span', 'badge text-bg-' + (latest.sample ? 'secondary' : 'success'), latest.kind),
        el('strong', '', latest.sample ? 'Sample webhook received' : 'Webhook received'),
        el('span', 'ms-auto small text-muted', new Date(latest.receivedAt).toLocaleTimeString())
      );
      box.append(top, el('p', 'mb-2', explain[latest.kind] || explain.default));

      const lp = latest.localPayment;
      if (lp) {
        const tx = lp.transaction || {};
        const dl = el('dl', 'row mb-2 small');
        const add = (label, value) => {
          if (value) dl.append(el('dt', 'col-sm-4', label), el('dd', 'col-sm-8 mb-0', String(value)));
        };
        add('Payment ID', lp.paymentId);
        add('Payment context ID', lp.paymentContextId);
        add('Transaction ID', tx.id);
        add('Transaction status', tx.status);
        add('Amount', tx.amount);
        box.append(dl);
      }

      const details = el('details');
      details.open = detailsOpen;
      details.addEventListener('toggle', () => {
        detailsOpen = details.open;
      });
      details.append(
        el('summary', 'small', 'View payload'),
        el('pre', 'small mb-0', JSON.stringify({ kind: latest.kind, timestamp: latest.timestamp, subject: latest.subject }, null, 2))
      );
      box.append(details);
      host.append(box);
    }

    function load() {
      return fetch('/webhooks/events')
        .then((response) => response.json())
        .then((events) => {
          const latest = events[0] || null;
          const id = latest ? latest.id : 0;
          if (!baselineSet) {
            baselineSet = true;
            lastId = id;
          } else if (id !== lastId) {
            if (latest && id > lastId && window.KS && KS.sidebar) {
              KS.sidebar.step('Webhook received: ' + latest.kind, explain[latest.kind] || explain.default, 'success');
            }
            lastId = id;
          }
          if (shownId !== id) {
            shownId = id;
            render(latest);
          }
          opts.onUpdate(events);
        })
        .catch((err) => console.warn('Could not load webhooks:', err));
    }

    load();
    setInterval(load, POLL_MS);
  }

  return { mount };
})();
