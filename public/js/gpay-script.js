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
      .then(KS.sidebar.tap('Client token used to load Google Pay', 'The client token creates the Braintree client and the googlePayment component, which prepares Google Pay requests with Braintree as the payment gateway.'))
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
              KS.sidebar.step('Customer clicks Google Pay', 'createPaymentDataRequest() builds the request (amount, currency and the Braintree gateway details) and loadPaymentData() opens the Google Pay sheet.');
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
                .then(KS.sidebar.tap('Customer approves in Google Pay', 'The customer chose a card in the Google Pay sheet and approved. Google returns encrypted payment data to the page.'))
                .then((paymentData) => googlePayment.parseResponse(paymentData))
                .then(KS.sidebar.tap('Payment data converted to a nonce', 'googlePayment.parseResponse() gives Google’s payment data to Braintree and returns a payment method nonce. In this flow the nonce goes straight to the merchant’s server, with no separate 3D Secure step.'))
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

        KS.sidebar.step('Payment UI shown', 'The Google Pay button is rendered by Google’s PaymentsClient (TEST environment in this demo).');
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
