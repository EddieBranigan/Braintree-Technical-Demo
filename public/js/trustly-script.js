// Trustly module. Requires ks-core.js.
window.KS = window.KS || {};

KS.trustly = (function () {
  // Creates the Trustly payment context on the server, then redirects the buyer to the approval url.
  function start({ givenName, familyName, phoneNumber, email, amount }) {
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
        window.location.href = approvalUrl;
      });
  }

  return { start };
})();

// Standalone page (/trustly)
if (document.getElementById("trustly-button")) {
  const trustly = document.getElementById("trustly-button");
  const message = document.getElementById("checkout-message");
  const amount = "15.00";
  const inputValue = (id) => document.getElementById(id).value.trim();

  trustly.addEventListener("click", () => {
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
      message.textContent = `Could not start Trustly payment: ${error.message}`;
      trustly.disabled = false;
    });
  });
}
