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

    return KS.core.fetchToken().then(KS.sidebar.tap('Client token used to load the SDK components', 'The client token authorises this page to talk to Braintree. It is passed to the Hosted Fields and 3D Secure components, which load the card inputs and the 3DS handler.')).then((clientToken) =>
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
          KS.sidebar.step('Customer submits their card details', 'Clicking Buy calls hostedFields.tokenize(). The card details go straight from the iframes to Braintree, which returns a single-use payment method nonce.');
          return hostedFields
            .tokenize()
            .then(KS.sidebar.tap('Nonce created, sent for 3D Secure', 'The nonce stands in for the card. Before taking payment it is sent, with the card BIN, amount and billing details, to threeDSecure.verifyCard() so the issuer can authenticate the customer. A challenge may appear.'))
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
              KS.sidebar.step(payload.liabilityShifted ? '3D Secure passed' : '3D Secure did not shift liability', payload.liabilityShifted ? 'Authentication succeeded and liability shifted to the issuer. verifyCard() returned a new, 3DS-verified nonce, which is now sent to the merchant’s server.' : 'Liability did not shift, so the merchant stops here and does not send the nonce to the server.', payload.liabilityShifted ? 'success' : 'error');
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
              KS.sidebar.step('Something went wrong', err.message, 'error');
              console.error("Hosted Fields payment error:", err);
              opts.onResult({ success: false, message: err.message });
            });
        }
      }))
      .then(KS.sidebar.tap('Payment UI shown', 'The card number, expiry and CVV inputs are iframes served by Braintree, so raw card data never touches the merchant’s page or server. Test card details are pre-filled. Press Buy to continue.'))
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
