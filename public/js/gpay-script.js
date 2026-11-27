// Google Pay module. Requires ks-core.js.
window.KS = window.KS || {};

KS.googlePay = (function () {
  const defaults = {
    container: "#google-pay-button",
    amount: "100.00",
    currency: "GBP",
    buttonOptions: {},
    onResult: (result) => KS.core.renderResult(result)
  };

  function mount(options) {
    const opts = Object.assign({}, defaults, options);

    return KS.core
      .fetchToken()
      .then((clientToken) =>
        braintree.client.create({ authorization: clientToken })
      )
      .then((client) =>
        braintree.googlePayment.create({
          client,
          googlePayVersion: 2,
          googleMerchantId: "YOUR_GOOGLE_MERCHANT_ID" // Replace with your actual Google Merchant ID
        })
      )
      .then((googlePayment) => {
        const paymentsClient = new google.payments.api.PaymentsClient({
          environment: "TEST" // Change to 'PRODUCTION' when going live
        });

        const button = paymentsClient.createButton(
          Object.assign({}, opts.buttonOptions, {
            onClick: () => {
              const paymentDataRequest = googlePayment.createPaymentDataRequest(
                {
                  transactionInfo: {
                    currencyCode: opts.currency,
                    totalPriceStatus: "FINAL",
                    totalPrice: opts.amount
                  }
                }
              );

              paymentsClient
                .loadPaymentData(paymentDataRequest)
                .then((paymentData) => googlePayment.parseResponse(paymentData))
                .then((result) =>
                  KS.core.postSale({
                    paymentMethodNonce: result.nonce,
                    amount: opts.amount
                  })
                )
                .then(opts.onResult)
                .catch((err) => {
                  console.error("Error processing payment:", err);
                  opts.onResult({ success: false, message: err.message });
                });
            }
          })
        );

        document.querySelector(opts.container).appendChild(button);
      });
  }

  return { mount };
})();

// Standalone page (/gpay)
if (document.getElementById("google-pay-button")) {
  KS.googlePay
    .mount()
    .catch((error) => console.error("Error setting up Google Pay:", error));
}
