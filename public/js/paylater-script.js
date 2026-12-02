// PayPal Pay Later module. Requires ks-core.js.
window.KS = window.KS || {};

KS.payLater = (function () {
  const defaults = {
    container: "#paypal-button",
    amount: "50.00",
    currency: "GBP",
    shipping: true, // ask PayPal for a shipping address and offer shipping options
    lineItems: [
      {
        quantity: "1",
        unitAmount: "25.00",
        name: "Product A",
        description: "Product description right here.",
        productCode: "123ABC"
      },
      {
        quantity: "1",
        unitAmount: "25.00",
        name: "Product B",
        description: "Product description right here.",
        productCode: "XYZ567"
      }
    ],
    onResult: (result) => KS.core.renderResult(result)
  };

  const shippingOptions = (currency) => [
    {
      id: "shipping-speed-fast",
      type: "SHIPPING",
      label: "Fast Shipping",
      selected: true,
      amount: { value: "1.00", currency }
    },
    {
      id: "shipping-speed-slow",
      type: "SHIPPING",
      label: "Slow Shipping",
      selected: false,
      amount: { value: "1.00", currency }
    }
  ];

  // Loads (once) the PayPal SDK used by the Pay Later / PayPal buttons and messaging.
  function loadSdk(options) {
    const opts = Object.assign({}, defaults, options);
    return KS.core.loadPayPal("checkout", {
      getToken: () => KS.core.fetchToken(),
      createOptions: {},
      sdkOptions: {
        components: "buttons,messages",
        currency: opts.currency,
        intent: "authorize",
        "enable-funding": "paylater",
        "buyer-country": "GB"
      }
    });
  }

  // Renders the Pay Later button. Resolves once rendered (the button handles its own payment).
  function mount(options) {
    const opts = Object.assign({}, defaults, options);

    return loadSdk(opts).then(({ paypalCheckout, deviceData }) => {
        document.querySelector(opts.container).replaceChildren();

        return paypal
          .Buttons({
            style: {
              branding: true,
              layout: "vertical",
              height: 55,
              shape: "rect",
              borderRadius: 12,
              color: "blue"
            },
            fundingSource: paypal.FUNDING.PAYLATER,

            createOrder: () => {
              KS.sidebar.step('Customer clicks the Pay Later button', 'PayPal calls createOrder. The merchant uses paypalCheckout.createPayment() to create the PayPal order (amount, currency, line items, shipping options). PayPal then opens its checkout window where the customer logs in and picks a Pay Later offer.');
              //https://braintree.github.io/braintree-web/current/PayPalCheckout.html#createPayment
              const payment = {
                flow: "checkout",
                amount: opts.amount,
                currency: opts.currency,
                intent: "authorize",
                displayname: "company name",
                lineItems: opts.lineItems
              };
              if (opts.shipping) {
                payment.enableShippingAddress = true;
                payment.shippingAddressEditable = true;
                payment.shippingOptions = shippingOptions(opts.currency);
              }
              return paypalCheckout.createPayment(payment);
            },

            onApprove: (data) =>
              paypalCheckout
                .tokenizePayment(data)
                .then(KS.sidebar.tap('Customer approved in PayPal', 'The customer approved the payment and tokenizePayment() exchanged that approval for a payment method nonce. PayPal authenticates the customer itself, so there is no 3D Secure step: the nonce goes straight to the merchant’s server.'))
                .then((payload) =>
                  KS.core.postSale({
                    paymentMethodNonce: payload.nonce,
                    deviceData: deviceData,
                    amount: opts.amount
                  })
                )
                .then(opts.onResult),

            onCancel: () => {
              KS.sidebar.step('Customer cancelled', 'The customer closed or cancelled the PayPal window. No nonce was created and no transaction was made.', 'error');
              alert('Buyer cancelled payment.');
            },

            onError: (err) =>
              console.log(
                `Error loading PayPal Checkout Button and the err is ${err}`
              )
          })
          .render(opts.container)
          .then(KS.sidebar.tap('Payment UI shown', 'The PayPal SDK renders the Pay Later button and message. PayPal only shows Pay Later when the buyer country, currency and amount are eligible.'));
      });
  }

  return { mount, loadSdk };
})();

// Standalone page (/paylater)
if (document.getElementById("paypal-button")) {
  KS.payLater
    .mount()
    .catch((err) => console.error("Error setting up Pay Later:", err));
}
