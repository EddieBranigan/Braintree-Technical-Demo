var submitButton = document.getElementById("submit-button");
KS.sidebar.step('Step-by-step walkthroughs', 'For a step-by-step walkthrough of individual payment methods, select them from the Pay from Checkout section in the navbar.');

const amount = "500.00";
let lineItems = [
  {
    quantity: "1",
    unitAmount: "250",
    name: "Product A",
    description: "Magic Beans.",
    productCode: "123ABC",
    kind: "debit",
    totalAmount: "250",
  },
  {
    quantity: "1",
    unitAmount: "250",
    name: "Product B",
    description: "Playstation 7",
    productCode: "XYZ567",
    kind: "debit",
    totalAmount: "250",
  }
];
let billingAddress = {
  givenName: "Tony",
  surname: "Stark",
  email: "tony@avengers.com",
  phoneNumber: "8101234567",
  streetAddress: "555 Smith St.",
  extendedAddress: "#5",
  locality: "Oakland",
  region: "CA",
  postalCode: "12345",
  countryCodeAlpha2: "US",
};
let customer = {
  firstName: "Tony",
  lastName: "Stark",
  email: "tony@avengers.com",
};
let shippingAddress = {
  firstName: "Tony",
  lastName: "Stark",
  email: "tony@avengers.com",
};
var threeDSecureParameters = {
  amount: amount,
  email: "test@example.com",
  customer: customer,
  billingAddress: billingAddress,
  shippingAddress: shippingAddress,
};

function customerFlow(customer) {
  if (customer == "new") {
    const customerId = "";
    document.getElementById("consentRow").style.display = "block";
    startDropin(customerId);
  } else {
    const customerId = "40393063381";
    startDropin(customerId);
  }
}

function startDropin(customerId) {
  document.getElementById("buttonRow").innerHTML =
    "<img src='img/loading.gif' style='width:48px;height:28px;'>";

  fetch(`/checkout/${customerId}`)
    .then(response => response.text())
    .then((client_token) => {
      braintree.dropin.create(
        {
          dataCollector: true,
          //merchantAccountId: "IntegrationTutorials-GB",
          authorization: client_token,
          amount: "500.00",
          container: "#dropin-container",
          card: {
            overrides: {
              fields: {
                number: {
                  prefill: "4242424242424242",
                },
                expirationDate: {
                  prefill: "09/29",
                },
              },
            },
          },
          threeDSecure: {
            authorization: client_token,
            version: 2.2,
          },
          googlePay: {
            googlePayVersion: 2,
            //googleMerchantId: 'merchant-id-from-google',
            transactionInfo: {
              totalPriceStatus: "FINAL",
              totalPrice: amount,
              currencyCode: "GBP",
              countryCode: "GB",
            },
            allowedPaymentMethods: [
              {
                type: "CARD",
                parameters: {
                  billingAddressRequired: true,
                  billingAddressParameters: {
                    format: "FULL",
                  },
                },
              },
            ],
          },
          paypal: {
            flow: "checkout",
            amount: "25.00",
            commit: true,
            currency: "GBP",
            //lineItems: lineItems,
            buttonStyle: {
              color: "black",
              size: "large",
              shape: "rect",
            },
            vault: { vaultPayPal: false },
            enableShippingAddress: true,
            shippingAddressEditable: false,
            shippingAddressOverride: {
              recipientName: "Scruff McGruff",
              line1: "Paraspar Ltd",
              line2: 'quity House, 128-136"',
              city: "Edgware",
              countryCode: "GB",
              postalCode: "HA8 7EL",
              state: "middlesex",
              phone: "123.456.7890",
            },
          },
        },
        (createErr, instance) => {
          document.getElementById("buttonRow").style.display = "none";
          document.getElementById("dropinRow").style.display = "block";
          submitButton.addEventListener("click", (clickEvent) => {
            submitButton.style.visibility = "hidden";
            clickEvent.preventDefault();
            console.log("Problems creating instance:" + createErr)
            instance.requestPaymentMethod(
              {
                threeDSecure: threeDSecureParameters,
                challengeRequested: true,
                collectDeviceData: true,
              },
              (err, payload) => {
                typeof(payload.deviceData);
                console.log(payload.deviceData);

                if (err) {
                  console.log(err);
                }
                document.getElementById("checkout-message").innerHTML =
                  "Payload nonce: <pre>" + payload.nonce + "</pre>";

                fetch("/checkout", {
                  method: "POST",
                  body: JSON.stringify({
                    paymentMethodNonce: payload.nonce,
                    deviceData: payload.deviceData,
                    lineItems: lineItems,
                    amount: amount,
                  }),
                  headers: {
                    "Content-Type": "application/json",
                  },
                })
                  .then((response) => response.json())
                  .then((result) => {
                    instance.teardown((teardownErr) => {
                      if (teardownErr) {
                        console.error("Could not tear down Drop-in UI!");
                      } else {
                        console.info("Drop-in UI has been torn down!");
                      }
                    });

                    if (result.success) {
                      document.getElementById("checkout-message").innerHTML =
                        "<h2>Transaction was successful</h2>\n\n" +
                        "<pre>" +
                        JSON.stringify(result, null, 3) +
                        "</pre>";
                    } else {
                      document.getElementById("checkout-message").innerHTML =
                        "<h2>Transaction Failed :(</h2>\n\n" +
                        "<pre>" +
                        JSON.stringify(result, null, 3) +
                        "</pre>";
                    }
                  });
              }
            );
          });
        }
      );
    });
}
