// General checkout demo: composes the shared payment modules (KS.*) into one page.
(function () {
  const currency = "GBP";
  const symbol = "£";
  const payer = {
    givenName: "Joe",
    familyName: "Bloggs",
    email: "joe.bloggs@example.com",
    phoneNumber: "+447700900000"
  };
  const shippingOption = "Fast Shipping (1-2 working days)";
  const shippingAddress = ["1 Example Street", "London", "SW1A 1AA", "United Kingdom"];
  const items = [
    { name: "144Hz gaming monitor", quantity: 2, unitAmount: "699.99", productCode: "MON144" },
    { name: "Wireless gaming mouse", quantity: 1, unitAmount: "149.99", productCode: "MOUSE01" },
    { name: "Mechanical switch keyboard with wrist rest", quantity: 1, unitAmount: "199.99", productCode: "KEYB01" }
  ];

  // Work in pence to avoid floating point drift
  const toPence = (value) => Math.round(parseFloat(value) * 100);
  const format = (pence) =>
    symbol + (pence / 100).toLocaleString("en-GB", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

  const totalPence = items.reduce((sum, i) => sum + toPence(i.unitAmount) * i.quantity, 0);
  const amount = (totalPence / 100).toFixed(2);
  const lineItems = items.map((i) => ({
    quantity: String(i.quantity),
    unitAmount: i.unitAmount,
    name: i.name,
    description: i.name,
    productCode: i.productCode
  }));

  const statusEl = document.getElementById("ck-status");
  const resultEl = document.getElementById("checkout-message");
  const payButton = document.getElementById("ck-pay");

  // ----- Customer / shipping details -----
  document.getElementById("ck-customer").textContent = `${payer.givenName} ${payer.familyName} · ${payer.email}`;
  document.getElementById("ck-shipping-option").textContent = shippingOption;
  document.getElementById("ck-shipping-address").textContent = shippingAddress.join(", ");

  // ----- Summary -----
  document.getElementById("ck-total-heading").textContent = format(totalPence);
  document.getElementById("ck-total").textContent = format(totalPence);
  payButton.textContent = "Pay " + format(totalPence);
  document.getElementById("ck-items").append(
    ...items.map((i) => {
      const row = document.createElement("div");
      row.className = "ck-item";
      const name = document.createElement("div");
      name.className = "ck-item-name";
      name.textContent = i.name;
      const price = document.createElement("div");
      price.textContent = format(toPence(i.unitAmount) * i.quantity);
      const detail = document.createElement("div");
      detail.className = "ck-item-detail";
      detail.textContent = `Quantity ${i.quantity} • ${format(toPence(i.unitAmount))} each`;
      row.append(name, price, detail);
      return row;
    })
  );

  const showResult = (result) => KS.core.renderResult(result, resultEl);

  // ----- Payment methods -----
  // mount() resolves to { pay() } for methods paid with the bottom button, or {} for methods that
  // render their own button.
  const methods = {
    card: {
      mount: () =>
        KS.hostedFields.mount({
          selectors: { number: "#ckCardNumber", cvv: "#ckCvv", expirationDate: "#ckExpiry" },
          amount,
          email: payer.email,
          onResult: showResult
        })
    },
    paypal: {
      ownButton: "#ck-paypal",
      mount: () =>
        KS.paypal
          .mount({ container: "#ck-paypal", amount, currency, lineItems, shipping: false, onResult: showResult })
          .then(() => ({}))
    },
    paylater: {
      ownButton: "#ck-paylater",
      mount: () =>
        KS.payLater
          .mount({ container: "#ck-paylater", amount, currency, lineItems, shipping: false, onResult: showResult })
          .then(() => ({}))
    },
    gpay: {
      ownButton: "#ck-gpay",
      mount: () =>
        KS.googlePay
          .mount({
            container: "#ck-gpay",
            amount,
            currency,
            buttonOptions: { buttonColor: "black", buttonType: "pay", buttonSizeMode: "fill" },
            onResult: showResult
          })
          .then(() => ({}))
    },
    applepay: {
      ownButton: "#ck-applepay",
      mount: () =>
        KS.applePay
          .mount({ container: "#ck-applepay", amount, currency, countryCode: "GB", label: "EdCo", onResult: showResult })
          .then(() => ({}))
    },
    bancontact: {
      mount: () =>
        KS.localPayment.mount({
          givenName: payer.givenName,
          surname: payer.familyName,
          email: payer.email,
          onResult: (result) =>
            showResult(result.success ? { success: true, message: "Bancontact payment authorised", nonce: result.nonce } : result)
        })
    },
    trustly: {
      mount: () =>
        Promise.resolve({
          pay: () => KS.trustly.start(Object.assign({ amount }, payer))
        })
    }
  };

  const instances = {};
  let activeKey = null;
  let activeInstance = null;

  function select(key) {
    activeKey = key;
    activeInstance = null;
    const method = methods[key];
    // Methods with their own button (PayPal / Pay Later) show it in place of the Pay button
    document.querySelectorAll(".ck-own-button").forEach((el) => {
      el.hidden = !method.ownButton || !el.matches(method.ownButton);
    });
    payButton.hidden = !!method.ownButton;
    payButton.disabled = true;
    statusEl.textContent = "";

    document.querySelectorAll(".ck-panel").forEach((panel) => {
      panel.hidden = panel.dataset.panel !== key;
    });

    if (!instances[key]) {
      instances[key] = method.mount();
    }
    instances[key]
      .then((instance) => {
        if (activeKey !== key) return;
        activeInstance = instance;
        payButton.disabled = !instance.pay;
      })
      .catch((err) => {
        console.error(`Could not set up ${key}:`, err);
        delete instances[key];
        if (activeKey === key) statusEl.textContent = `Could not load this payment method: ${err.message || err}`;
      });
  }

  document.querySelectorAll('input[name="ck-method"]').forEach((radio) => {
    radio.addEventListener("change", () => select(radio.value));
  });

  payButton.addEventListener("click", () => {
    if (!activeInstance || !activeInstance.pay) return;
    payButton.disabled = true;
    statusEl.textContent = "";
    Promise.resolve(activeInstance.pay())
      .catch((err) => {
        console.error("Payment error:", err);
        statusEl.textContent = `Payment failed: ${err.message || err}`;
      })
      .finally(() => {
        payButton.disabled = false;
      });
  });

  // ----- Pay Later messaging (always loaded, shown above the total order amount) -----
  KS.payLater
    .loadSdk({ currency })
    .then(() =>
      paypal
        .Messages({
          amount,
          style: { layout: "text", logo: { type: "inline" }, text: { align: "center", size: 16 } }
        })
        .render("#ck-messaging")
    )
    .catch((err) => console.error("Error setting up Pay Later messaging:", err));
})();
