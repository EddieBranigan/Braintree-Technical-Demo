// Shared helpers used by every payment module (hf, gpay, paylater, editFI, lpm, trustly).
window.KS = window.KS || {};

KS.core = (function () {
  function fetchToken(customerId) {
    return fetch("/checkout/" + (customerId || ""), { mode: "cors" }).then(
      (response) => response.text()
    );
  }

  function postSale(payload) {
    return fetch("/checkout", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload)
    }).then((response) => response.json());
  }

  // Default result renderer: writes into #checkout-message (or the element passed in).
  function renderResult(result, target) {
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
      .then((token) => braintree.client.create({ authorization: token }))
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
      );

    paypalState = { mode, promise };
    promise.catch(() => {
      if (paypalState && paypalState.promise === promise) paypalState = null;
    });
    return promise;
  }

  return { fetchToken, postSale, renderResult, loadPayPal };
})();
