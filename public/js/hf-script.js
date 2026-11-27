// Hosted Fields + 3DS module. Requires ks-core.js.
window.KS = window.KS || {};

KS.hostedFields = (function () {
  const defaults = {
    selectors: {
      number: "#hfCardNumber",
      cvv: "#hfCvv",
      expirationDate: "#hfExpiry"
    },
    prefill: {
      number: "4000 0000 0000 1091",
      cvv: "123",
      expirationDate: "05 / 28"
    },
    amount: "250.00",
    vault: true,
    email: "test@123.ie",
    buyerAddress: {
      givenName: "Jane",
      surname: "Doe",
      phoneNumber: "1234567890",
      streetAddress: "123 Box Street",
      extendedAddress: "Anytown",
      locality: "Here",
      region: "CA",
      postalCode: "12345",
      countryCodeAlpha2: "US"
    },
    onResult: (result) => KS.core.renderResult(result)
  };

  // Sets up the fields and resolves to { pay() }. pay() tokenizes, runs 3DS and creates the sale.
  function mount(options) {
    const opts = Object.assign({}, defaults, options);

    return KS.core.fetchToken().then((clientToken) =>
      Promise.all([
        braintree.hostedFields.create({
          authorization: clientToken,
          styles: { input: { "text-align": "center" } },
          fields: {
            number: {
              selector: opts.selectors.number,
              prefill: opts.prefill.number
            },
            cvv: { selector: opts.selectors.cvv, prefill: opts.prefill.cvv },
            expirationDate: {
              selector: opts.selectors.expirationDate,
              prefill: opts.prefill.expirationDate
            }
          }
        }),
        braintree.threeDSecure.create({
          authorization: clientToken,
          version: 2
        })
      ]).then(([hostedFields, threeDS]) => ({
        pay() {
          return hostedFields
            .tokenize()
            .then((payload) =>
              threeDS.verifyCard({
                onLookupComplete: (data, next) => next(),
                collectDeviceData: true,
                amount: opts.amount,
                nonce: payload.nonce,
                bin: payload.details.bin,
                email: opts.email,
                billingAddress: opts.buyerAddress
              })
            )
            .then((payload) => {
              if (!payload.liabilityShifted) {
                console.log("cancelling transaction, liability did not shift");
                return opts.onResult({
                  success: false,
                  message: "Liability Shift Failed",
                  payload
                });
              }
              return KS.core
                .postSale({
                  paymentMethodNonce: payload.nonce,
                  deviceData: payload.deviceData,
                  amount: opts.amount,
                  vault: opts.vault
                })
                .then(opts.onResult);
            })
            .catch((err) => {
              console.error("Hosted Fields payment error:", err);
              opts.onResult({ success: false, message: err.message });
            });
        }
      }))
    );
  }

  return { mount };
})();

// Standalone page (/hosted-fields): wire up the existing form.
if (document.getElementById("hfCardNumber")) {
  KS.hostedFields
    .mount()
    .then((instance) => {
      document
        .querySelector("#submit")
        .addEventListener("click", () => instance.pay());
    })
    .catch((err) => console.error("Error setting up Hosted Fields:", err));
}
