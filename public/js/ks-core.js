// Shared helpers used by every payment module (hf, gpay, paylater, editFI, lpm, trustly).
window.KS = window.KS || {};
KS.sidebar = KS.sidebar || { step() {}, tap: () => (value) => value }; // replaced by ks-sidebar.js on pages that enable the sidebar

KS.core = (function () {
  function fetchToken(customerId) {
    KS.sidebar.step('Requesting a client token', 'The browser asks the merchant’s server for a client token (GET /checkout' + (customerId ? '/' + customerId : '') + '). The server calls Braintree’s clientToken.generate()' + (customerId ? ' with the customer ID, so the SDK can offer this returning customer’s saved payment methods.' : '.'));
    return fetch("/checkout/" + (customerId || ""), { mode: "cors" }).then(
      (response) => response.text()
    ).then((token) => {
      KS.sidebar.step('Client token received', 'The token authorises this page to talk to Braintree. It is used next to load the client SDK components for the chosen payment method.');
      return token;
    });
  }

  function postSale(payload) {
    KS.sidebar.step('Nonce sent to the merchant’s server', 'The browser POSTs the payment method nonce, device data and amount to /checkout on the merchant’s server. The nonce stands in for the customer’s payment details, so no card data reaches the server.');
    return fetch("/checkout", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload)
    }).then((response) => response.json()).then((result) => {
      const tx = result && result.transaction;
      KS.sidebar.step(result && result.success ? 'Server captured the payment' : 'Server could not complete the payment', result && result.success ? 'The server called Braintree’s transaction.sale() with the nonce and submitForSettlement: true, so the payment was authorised and captured in one step. Braintree returned status: ' + (tx && tx.status) + '.' : 'Braintree did not approve the transaction. Reason: ' + ((result && result.message) || (tx && tx.status) || 'unknown') + '.', result && result.success ? 'success' : 'error');
      return result;
    });
  }

  // Default result renderer: writes into #checkout-message (or the element passed in).
  function renderResult(result, target) {
    KS.sidebar.step(result && result.success ? 'Merchant shows the customer a success message' : 'Merchant tells the customer the payment failed', result && result.success ? 'The page reads the server’s response and confirms the payment to the customer (here the raw JSON response is shown so you can inspect it). A real checkout would move on to an order confirmation page.' : 'The page reads the server’s response and tells the customer the payment did not go through (here with the raw response). A real checkout would explain the problem and let them try again.', result && result.success ? 'success' : 'error');
    const el = target || document.getElementById("checkout-message");
    if (!el) return;
    const heading = document.createElement("h2");
    heading.textContent =
      result && result.success
        ? "Transaction was successful"
        : "Transaction Failed :(";
    const pre = document.createElement("pre");
    pre.textContent = JSON.stringify(result, null, 3);
    el.replaceChildren(heading, pre);
  }

  // The PayPal JS SDK can only be loaded with one set of parameters at a time, and the
  // PayPal vault ("edit F.I.") and Pay Later checkout flows need different ones. This loads the
  // SDK for the requested mode and, if a different mode was loaded before, tears that one down first.
  let paypalState = null;

  function loadPayPal(mode, { getToken, createOptions, sdkOptions }) {
    if (paypalState && paypalState.mode === mode) return paypalState.promise;

    const previous = paypalState
      ? paypalState.promise
          .then((state) => state.paypalCheckout.teardown())
          .catch(() => {})
      : Promise.resolve();

    const promise = previous
      .then(() => {
        delete window.paypal;
        return getToken();
      })
      .then((token) => {
        KS.sidebar.step('Client token used to load the SDK components', 'The client token is used to create the Braintree client, the device data collector (for fraud tools) and the PayPal Checkout component, which then loads the PayPal JS SDK.');
        return braintree.client.create({ authorization: token });
      })
      .then((client) =>
        Promise.all([
          braintree.dataCollector
            .create({ client, paypal: true })
            .catch((err) => {
              console.error("Data collector error:", err);
              return {};
            }),
          braintree.paypalCheckout.create(
            Object.assign({ client }, createOptions)
          )
        ])
      )
      .then(([dataCollector, paypalCheckout]) =>
        paypalCheckout.loadPayPalSDK(sdkOptions).then((loaded) => ({
          paypalCheckout: loaded || paypalCheckout,
          deviceData: dataCollector.deviceData
        }))
      )
      .then(KS.sidebar.tap('PayPal SDK loaded', 'The PayPal JS SDK is ready, along with the device data collected for fraud screening. The PayPal buttons can now be rendered.'));

    paypalState = { mode, promise };
    promise.catch(() => {
      if (paypalState && paypalState.promise === promise) paypalState = null;
    });
    return promise;
  }

  return { fetchToken, postSale, renderResult, loadPayPal };
})();
