// Apple Pay module (based on the Braintree Apple Pay codepen). Requires ks-core.js, braintree client + apple-pay.
window.KS = window.KS || {};

KS.applePay = (function () {
  const defaults = {
    container: "#apple-pay-button",
    amount: "15.00",
    currency: "GBP",
    countryCode: "GB",
    label: "Test merchant",
    onResult: (result) => KS.core.renderResult(result)
  };

  const supported = () =>
    !!(window.ApplePaySession && ApplePaySession.supportsVersion(3) && ApplePaySession.canMakePayments());

  // Renders the Apple Pay button. Resolves once rendered (the button handles its own payment).
  // Rejects if the browser/device can't use Apple Pay.
  function mount(options) {
    const opts = Object.assign({}, defaults, options);

    if (!supported()) {
      return Promise.reject(
        new Error("Apple Pay is not supported in this browser. Use Safari or an iOS device with a card in Wallet.")
      );
    }

    return KS.core
      .fetchToken()
      .then(KS.sidebar.tap('Client token used to load Apple Pay', 'The client token creates the Braintree client and the applePay component, which builds the Apple Pay payment request and handles merchant validation.'))
      .then((authorization) => braintree.client.create({ authorization }))
      .then((client) => braintree.applePay.create({ client }))
      .then((applePay) => {
        const button = document.createElement("button");
        button.type = "button";
        button.setAttribute("aria-label", "Pay with Apple Pay");
        button.style.cssText =
          "-webkit-appearance:-apple-pay-button;-apple-pay-button-type:pay;-apple-pay-button-style:black;" +
          "width:100%;height:55px;border:0;border-radius:12px;cursor:pointer;";

        button.addEventListener("click", (event) => {
          event.preventDefault();
          KS.sidebar.step('Customer clicks Apple Pay', 'The merchant builds a payment request (country, currency, total and required billing fields) and starts an ApplePaySession, which opens the Apple Pay sheet.');

          const paymentRequest = applePay.createPaymentRequest({
            countryCode: opts.countryCode,
            currencyCode: opts.currency,
            total: { label: opts.label, amount: opts.amount },
            requiredBillingContactFields: ["postalAddress", "name", "phone", "email"]
          });

          const session = new ApplePaySession(3, paymentRequest);

          session.onvalidatemerchant = (e) => {
            KS.sidebar.step('Merchant validation', 'Safari gives the page a validation URL. applePay.performValidation() asks Apple, through Braintree, for a merchant session so Apple knows the request comes from a verified merchant.');
            applePay
              .performValidation({ validationURL: e.validationURL, displayName: opts.label })
              .then((merchantSession) => session.completeMerchantValidation(merchantSession))
              .catch((err) => {
                console.error("Apple Pay merchant validation failed:", err);
                session.abort();
                opts.onResult({ success: false, message: err.message || "Merchant validation failed" });
              });
          };

          session.onpaymentauthorized = (e) => {
            KS.sidebar.step('Customer authorises with Face ID or Touch ID', 'The customer approved on their device. Apple returns an encrypted payment token to the page.');
            applePay
              .tokenize({ token: e.payment.token })
              .then(KS.sidebar.tap('Payment token converted to a nonce', 'applePay.tokenize() exchanges Apple’s token for a Braintree payment method nonce, which goes straight to the merchant’s server. Apple Pay is already authenticated on the device.'))
              .then((payload) =>
                KS.core.postSale({ paymentMethodNonce: payload.nonce, amount: opts.amount })
              )
              .then((result) => {
                KS.sidebar.step('Merchant tells the Apple Pay sheet the outcome', 'completePayment() closes the Apple Pay sheet with a success or failure status, based on the server’s response.');
                session.completePayment(
                  result && result.success === false ? ApplePaySession.STATUS_FAILURE : ApplePaySession.STATUS_SUCCESS
                );
                opts.onResult(result);
              })
              .catch((err) => {
                console.error("Error processing Apple Pay payment:", err);
                session.completePayment(ApplePaySession.STATUS_FAILURE);
                opts.onResult({ success: false, message: err.message });
              });
          };

          session.begin();
        });

        const container = document.querySelector(opts.container);
        KS.sidebar.step('Payment UI shown', 'The Apple Pay button is only shown because this browser and device support Apple Pay and have a card in Wallet.');
        container.replaceChildren(button);
      });
  }

  return { mount, supported };
})();

// Standalone page (/applepay)
if (document.getElementById("apple-pay-button")) {
  KS.applePay.mount().catch((error) => {
    console.error("Error setting up Apple Pay:", error);
    const msg = document.getElementById("applepay-compat");
    if (msg) msg.textContent = error.message;
  });
}
