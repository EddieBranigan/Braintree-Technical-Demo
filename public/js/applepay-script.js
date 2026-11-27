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

          const paymentRequest = applePay.createPaymentRequest({
            countryCode: opts.countryCode,
            currencyCode: opts.currency,
            total: { label: opts.label, amount: opts.amount },
            requiredBillingContactFields: ["postalAddress", "name", "phone", "email"]
          });

          const session = new ApplePaySession(3, paymentRequest);

          session.onvalidatemerchant = (e) => {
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
            applePay
              .tokenize({ token: e.payment.token })
              .then((payload) =>
                KS.core.postSale({ paymentMethodNonce: payload.nonce, amount: opts.amount })
              )
              .then((result) => {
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
