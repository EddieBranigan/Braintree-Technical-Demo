// General basket demo: express wallet buttons (PayPal, Google Pay, Apple Pay) straight from the basket.
(function () {
  const currency = "GBP";
  const symbol = "£";
  const items = [
    { name: "144Hz gaming monitor", quantity: 2, unitAmount: "699.99", productCode: "MON144", size: "27 inch", color: "Black", icon: "🖥️" },
    { name: "Wireless gaming mouse", quantity: 1, unitAmount: "149.99", productCode: "MOUSE01", size: "OS", color: "Black", icon: "🖱️" },
    { name: "Mechanical switch keyboard with wrist rest", quantity: 1, unitAmount: "199.99", productCode: "KEYB01", size: "Full size", color: "Black/White", icon: "⌨️" }
  ];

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

  const resultEl = document.getElementById("checkout-message");
  const statusEl = document.getElementById("bk-status");
  const showResult = (result) => KS.core.renderResult(result, resultEl);

  // ----- Basket rows -----
  const el = (tag, className, text) => {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
  };

  document.getElementById("bk-items").append(
    ...items.map((i) => {
      const row = el("div", "bk-item");
      const thumb = el("div", "bk-thumb", i.icon);

      const info = el("div", "bk-info");
      info.append(
        el("div", "bk-name", i.name),
        el("div", "bk-meta", `Item no: ${i.productCode}`),
        el("div", "bk-meta", `Size: ${i.size}`),
        el("div", "bk-meta", `Colour: ${i.color}`),
        el("div", "bk-meta", `Qty: ${i.quantity}`)
      );
      const actions = el("div", "bk-actions");
      actions.append(el("a", "", "Remove"), el("span", "", "|"), el("a", "", "Edit"));
      info.append(actions);

      row.append(
        thumb,
        info,
        el("div", "bk-col-price", format(toPence(i.unitAmount))),
        el("div", "bk-col-total", format(toPence(i.unitAmount) * i.quantity))
      );
      return row;
    })
  );

  document.getElementById("bk-subtotal").textContent = format(totalPence);
  document.getElementById("bk-total").textContent = format(totalPence);

  // ----- Express buttons -----
  const report = (name) => (err) => {
    console.error(`Error setting up ${name}:`, err);
    // Unsupported wallets (e.g. Apple Pay outside Safari) simply stay hidden
    if (name !== "Apple Pay") statusEl.textContent = `Could not load ${name}: ${err.message || err}`;
  };

  KS.paypal
    .mount({ container: "#bk-paypal", amount, currency, lineItems, shipping: false, onResult: showResult })
    .catch(report("PayPal"));

  KS.googlePay
    .mount({
      container: "#bk-gpay",
      amount,
      currency,
      buttonOptions: { buttonColor: "black", buttonType: "buy", buttonSizeMode: "fill" },
      onResult: showResult
    })
    .catch(report("Google Pay"));

  KS.applePay
    .mount({ container: "#bk-applepay", amount, currency, countryCode: "GB", label: "EdCo", onResult: showResult })
    .catch(report("Apple Pay"));

  // ----- Pay Later messaging -----
  KS.payLater
    .loadSdk({ currency })
    .then(() =>
      paypal
        .Messages({
          amount,
          style: { layout: "text", logo: { type: "inline" }, text: { align: "center", size: 14 } }
        })
        .render("#ck-messaging")
    )
    .catch((err) => console.error("Error setting up Pay Later messaging:", err));
})();
