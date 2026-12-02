// Local payment method module (currently Bancontact). Requires ks-core.js.
window.KS = window.KS || {};

KS.localPayment = (function () {
  const defaults = {
    amount: 15,
    currencyCode: "EUR",
    merchantAccountId: "IntegrationTutorials-NL", // EUR merchant account id required
    paymentType: "bancontact",
    paymentTypeCountryCode: "BE", // Must be Belgium for Bancontact
    displayName: "Test Store name",
    givenName: "Test",
    surname: "Customer",
    email: "payer@example.com",
    onResult: (result) => {
      if (result.success) {
        KS.sidebar.step('Merchant sends the customer to the order page', 'A nonce came back for the approved local payment, so the page redirects to an order confirmation page.');
        const order = result.order || {};
        const params = new URLSearchParams({
          method: order.method || "",
          amount: order.amount || "",
          currency: order.currency || "",
          ref: "KS-" + Date.now().toString(36).toUpperCase()
        });
        window.location.href = "/order-received?" + params.toString();
      } else {
        KS.core.renderResult(result);
      }
    }
  };

  // Resolves to { pay() }. pay() must be called from a click handler (it opens the buyer popup).
  function mount(options) {
    const opts = Object.assign({}, defaults, options);

    return KS.core
      .fetchToken()
      .then(KS.sidebar.tap('Client token used to load Local Payment', 'The client token creates the Braintree client and the localPayment component, which starts payments with local payment methods such as Bancontact.'))
      .then((clientToken) =>
        braintree.client.create({ authorization: clientToken })
      )
      .then((client) => braintree.localPayment.create({ client }))
      .then(KS.sidebar.tap('Payment UI shown', 'The local payment method buttons are shown (only Bancontact is wired up in this demo). Nothing sensitive is collected here: the customer pays at their bank or payment provider.'))
      .then((localPayment) => ({
        pay() {
          KS.sidebar.step('Customer clicks Bancontact', 'startPayment() is called straight from the click and opens a window to the payment provider. Braintree uses the amount, EUR currency, merchant account and billing country (BE for Bancontact) to create the payment.');
          return localPayment
            .startPayment({
              displayName: opts.displayName,
              merchantAccountId: opts.merchantAccountId,
              paymentTypeCountryCode: opts.paymentTypeCountryCode,
              paymentType: opts.paymentType,
              amount: opts.amount,
              currencyCode: opts.currencyCode,
              givenName: opts.givenName,
              surname: opts.surname,
              email: opts.email,
              fallback: {
                buttonText: "Fallback Button",
                url: window.location.origin + "/order-received",
                cancelButtonText: "Fallback Cancel Button",
                cancelUrl: window.location.origin + "/cancel"
              },
              address: {
                countryCode: opts.paymentTypeCountryCode // no countryCode passed for the address will cause the LPM to fail.
              },
              onPaymentStart: (data, continueCallback) => {
                KS.sidebar.step('Payment created', 'Braintree created the payment and returned payment ID ' + (data.paymentId) + '. This is the moment to store the ID on your server so you can match it to the webhook later. Calling continueCallback() sends the customer to their bank or payment provider.');
                continueCallback();
              }
            })
            .then((payload) => {
              KS.sidebar.step('Customer approved the payment', 'Braintree returned a nonce for the approved payment. This demo does not call transaction.sale() here. Instead, when Braintree sends the local_payment_completed webhook, the Capture transaction button at the bottom of the page uses the nonce in that webhook to create the transaction. This also works if the customer never returns to the site.');
              /* If the buyer is redirected back using the fallback url, submit the payload nonce for settlement.
                 If they approve but never reach your site, use webhooks for an event notification */
              opts.onResult({
                success: true,
                nonce: payload.nonce,
                payload,
                order: { method: opts.paymentType, amount: opts.amount, currency: opts.currencyCode }
              });
            })
            .catch((error) => {
              console.error("Error starting payment:", error);
              opts.onResult({ success: false, message: error.message });
            });
        }
      }));
  }

  return { mount, defaults };
})();

// Standalone page (/lpm): only the Bancontact button is wired up.
// On the /lpm page the order confirmation opens in a new tab, so this page stays open for the Capture button.
function openOrderInNewTab(result) {
  if (!result.success) return KS.core.renderResult(result);
  const order = result.order || {};
  const params = new URLSearchParams({
    method: order.method || '',
    amount: order.amount || '',
    currency: order.currency || '',
    ref: 'KS-' + Date.now().toString(36).toUpperCase()
  });
  const url = '/order-received?' + params.toString();
  KS.sidebar.step(
    'Order confirmation opens in a new tab',
    'The customer’s approved payment opens the order confirmation in a new tab, so this checkout page stays open.'
  );
  const tab = window.open(url, '_blank');
  if (!tab) {
    // The browser blocked the pop-up (it was not opened straight from a click), so offer a link instead.
    const link = document.createElement('a');
    link.href = url;
    link.target = '_blank';
    link.rel = 'noopener';
    link.textContent = 'Payment approved. Open your order confirmation in a new tab.';
    const box = document.getElementById('checkout-message');
    if (box) box.replaceChildren(link);
  }
}

if (document.getElementById("bancontact-button")) {
  KS.localPayment
    .mount({ onResult: openOrderInNewTab })
    .then((instance) => {
      document
        .getElementById("bancontact-button")
        .addEventListener("click", () => instance.pay());
    })
    .catch((error) =>
      console.error("Error creating local payment instance:", error)
    );
}

// Standalone page (/lpm): capture the transaction using the latest local_payment_completed webhook.
if (document.getElementById('lpm-capture-button')) {
  const button = document.getElementById('lpm-capture-button');
  const note = document.getElementById('lpm-capture-note');
  // Payments already sent for capture are remembered in this browser, so a page reload cannot capture the same payment twice.
  const STORE = 'ks-lpm-processed';
  const processed = new Set();
  try {
    JSON.parse(localStorage.getItem(STORE) || '[]').forEach((id) => processed.add(id));
  } catch (e) {}
  const remember = (paymentId) => {
    processed.add(paymentId);
    try {
      localStorage.setItem(STORE, JSON.stringify(Array.from(processed)));
    } catch (e) {}
  };
  let ready = null;
  let busy = false;

  KS.webhookLatest.mount('#webhook-latest', {
    onUpdate: (events) => {
      const latestCompleted = events.find((e) => e.kind === 'local_payment_completed' && e.localPayment && e.localPayment.paymentMethodNonce) || null;
      ready = latestCompleted && !processed.has(latestCompleted.localPayment.paymentId) ? latestCompleted : null;
      button.disabled = busy || !ready;
      if (!busy) {
        note.textContent = ready
          ? 'Ready to capture payment ' + ready.localPayment.paymentId + ' using the nonce from this webhook.'
          : latestCompleted
            ? 'Payment ' + latestCompleted.localPayment.paymentId + ' has already been processed. Make a new Bancontact payment to capture again.'
            : 'Waiting for a local_payment_completed webhook.';
      }
    }
  });

  button.addEventListener('click', () => {
    if (!ready) return;
    const event = ready;
    const lp = event.localPayment;
    const defaults = KS.localPayment.defaults;
    const amount = String((lp.transaction && lp.transaction.amount) || defaults.amount);
    busy = true;
    button.disabled = true;
    note.textContent = 'Capturing...';
    KS.sidebar.step(
      'Merchant captures the payment',
      'The merchant’s server takes the payment method nonce from the local_payment_completed webhook and creates the transaction with transaction.sale() and submitForSettlement: true, using the merchant account for this currency.'
    );
    KS.core
      .postSale({ paymentMethodNonce: lp.paymentMethodNonce, amount, merchantAccountId: defaults.merchantAccountId })
      .then((result) => {
        if (result && result.transaction) remember(lp.paymentId);
        KS.core.renderResult(result);
      })
      .catch((err) => KS.core.renderResult({ success: false, message: err.message }))
      .finally(() => {
        busy = false;
        note.textContent = 'Payment processed. Make a new Bancontact payment to capture again.';
      });
  });
}
