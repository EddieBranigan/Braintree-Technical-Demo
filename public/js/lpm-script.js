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
    onResult: (result) =>
      alert(`Send nonce from payload to server for capture and/or await webhook for capture.
      ${JSON.stringify(result.nonce)}`)
  };

  // Resolves to { pay() }. pay() must be called from a click handler (it opens the buyer popup).
  function mount(options) {
    const opts = Object.assign({}, defaults, options);

    return KS.core
      .fetchToken()
      .then((clientToken) =>
        braintree.client.create({ authorization: clientToken })
      )
      .then((client) => braintree.localPayment.create({ client }))
      .then((localPayment) => ({
        pay() {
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
                url: "https://localhost:3000/complete",
                cancelButtonText: "Fallback Cancel Button",
                cancelUrl: "https://localhost:3000/cancel"
              },
              address: {
                countryCode: opts.paymentTypeCountryCode // no countryCode passed for the address will cause the LPM to fail.
              },
              onPaymentStart: (data, continueCallback) => continueCallback()
            })
            .then((payload) => {
              /* If the buyer is redirected back using the fallback url, submit the payload nonce for settlement.
                 If they approve but never reach your site, use webhooks for an event notification */
              opts.onResult({ success: true, nonce: payload.nonce, payload });
            })
            .catch((error) => {
              console.error("Error starting payment:", error);
              opts.onResult({ success: false, message: error.message });
            });
        }
      }));
  }

  return { mount };
})();

// Standalone page (/lpm): only the Bancontact button is wired up.
if (document.getElementById("bancontact-button")) {
  KS.localPayment
    .mount()
    .then((instance) => {
      document
        .getElementById("bancontact-button")
        .addEventListener("click", () => instance.pay());
    })
    .catch((error) =>
      console.error("Error creating local payment instance:", error)
    );
}
