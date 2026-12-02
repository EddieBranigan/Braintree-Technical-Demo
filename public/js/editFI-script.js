// PayPal vault / "edit funding instrument" module (returning customer). Requires ks-core.js.
//https://developer.paypal.com/braintree/docs/guides/paypal/vault/javascript/v3/#returning-customer-experience
window.KS = window.KS || {};

KS.paypalVault = (function () {
  const defaults = {
    container: "#paypal-button",
    customerId: "40393063381",
    amount: "100.00",
    currency: "GBP",
    shipping: true,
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
    onResult: (result) => {
      console.log(result);
      KS.core.renderResult(result);
    }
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

  // Renders the PayPal vault button. Resolves once rendered (the button handles its own payment).
  function mount(options) {
    const opts = Object.assign({}, defaults, options);

    return KS.core
      .loadPayPal("vault", {
        getToken: () => KS.core.fetchToken(opts.customerId),
        createOptions: { autoSetDataUserIdToken: true },
        sdkOptions: {
          dataAttributes: {
            amount: opts.amount,
            components: "buttons,messages",
            currency: opts.currency,
            intent: "authorize",
            "enable-funding": "paylater",
            "buyer-country": "GB"
          }
        }
      })
      .then(({ paypalCheckout, deviceData }) => {
        document.querySelector(opts.container).replaceChildren();

        return paypal
          .Buttons({
            fundingSource: paypal.FUNDING.PAYPAL,
            style: {
              branding: true,
              layout: "vertical",
              size: "large",
              shape: "rect",
              color: "blue"
            },

            createOrder: () => {
              KS.sidebar.step('Customer clicks the PayPal button', 'createOrder runs: the merchant calls createPayment() with flow vault and requestBillingAgreement: true, so approving also saves the PayPal account to the customer’s vault. PayPal opens its checkout window where the customer can switch funding instrument or shipping option.');
              //https://braintree.github.io/braintree-web/current/PayPalCheckout.html#createPayment
              const payment = {
                flow: "vault",
                amount: opts.amount,
                currency: opts.currency,
                intent: "authorize",
                requestBillingAgreement: true,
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
                .then(KS.sidebar.tap('Customer approved in PayPal', 'The customer approved (including any change of funding instrument) and tokenizePayment() returned a payment method nonce. There is no 3D Secure step for PayPal, so the nonce goes straight to the merchant’s server.'))
                .then((payload) =>
                  KS.core.postSale({
                    paymentMethodNonce: payload.nonce,
                    deviceData: deviceData,
                    amount: opts.amount
                  })
                )
                .then(opts.onResult),

            onCancel: (data) =>
              console.log("PayPal payment canceled", JSON.stringify(data, 0, 2)),

            onError: (err) => console.error("PayPal error", err)
          })
          .render(opts.container)
          .then(KS.sidebar.tap('Payment UI shown', 'The PayPal button is rendered. The client token was generated for an existing customer ID and the component uses autoSetDataUserIdToken, so PayPal recognises this returning customer and can show their vaulted PayPal account and funding instruments, which they can edit at checkout.'));
      });
  }

  return { mount };
})();

// Standalone page (/editFI)
if (document.getElementById("paypal-button")) {
  KS.paypalVault
    .mount()
    .catch((err) => console.error("Error setting up PayPal:", err));
}
