// Trustly module. Requires ks-core.js.
window.KS = window.KS || {};

KS.trustly = (function () {
  // Creates the Trustly payment context on the server, then redirects the buyer to the approval url.
  function start({ givenName, familyName, phoneNumber, email, amount }) {
    KS.sidebar.step('Merchant server asked to create the payment', 'Trustly is a redirect flow with no client SDK. The browser sends the payer details and amount to /checkout/lpm-trustly and the merchant’s server calls Braintree’s GraphQL API (createNonInstantLocalPaymentContext) with the return and cancel URLs.');
    return fetch("/checkout/lpm-trustly", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ givenName, familyName, phoneNumber, email, amount })
    })
      .then((response) => {
        if (!response.ok) {
          return response.text().then((text) => {
            throw new Error(text || `Request failed: ${response.status}`);
          });
        }
        return response.text();
      })
      .then((approvalUrl) => {
        KS.sidebar.step('Customer sent to Trustly', 'The server returned an approval URL from Braintree. The browser now redirects the customer to Trustly, where they choose their bank and authorise the payment. Trustly then sends them back to the merchant’s return URL.');
        window.location.href = approvalUrl;
      });
  }

  return { start };
})();

// Standalone page (/trustly)
if (document.getElementById("trustly-button")) {
  KS.sidebar.step('Payment UI shown', 'The Trustly form is shown. No client token or JS SDK is needed for this method: everything happens through a server-to-server API call plus a redirect.');
  const trustly = document.getElementById("trustly-button");
  const message = document.getElementById("checkout-message");
  const amount = "15.00";
  const inputValue = (id) => document.getElementById(id).value.trim();

  trustly.addEventListener("click", () => {
    KS.sidebar.step('Customer clicks Pay with Trustly', 'The page checks the payer details (name, phone, email) and starts the flow.');
    const payer = {
      givenName: inputValue("trustlyFirstName"),
      familyName: inputValue("trustlyLastName"),
      phoneNumber: inputValue("trustlyPhone"),
      email: inputValue("trustlyEmail")
    };

    if (!payer.givenName || !payer.familyName || !payer.phoneNumber || !payer.email) {
      message.textContent = "Please complete all fields.";
      return;
    }

    trustly.disabled = true;
    message.textContent = "";

    KS.trustly.start(Object.assign({ amount }, payer)).catch((error) => {
      console.error("Error starting Trustly payment:", error);
      KS.sidebar.step('Could not start the Trustly payment', error.message, 'error');
      message.textContent = `Could not start Trustly payment: ${error.message}`;
      trustly.disabled = false;
    });
  });
}

// Standalone page (/trustly): show the latest webhook received.
if (document.getElementById('webhook-latest')) {
  KS.webhookLatest.mount('#webhook-latest');
}
