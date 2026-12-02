const express = require("express");
const router = express.Router();
const braintree = require("braintree");
const dotenv = require("dotenv").config();

// GraphQL mutation to initiate a Trustly local payment.
const CREATE_TRUSTLY_CONTEXT = `
  mutation CreateNonInstantLocalPaymentContext($input: CreateNonInstantLocalPaymentContextInput!) {
    createNonInstantLocalPaymentContext(input: $input) {
      paymentContext { approvalUrl }
    }
  }
`;

const gateway = new braintree.BraintreeGateway({
  //Integration Tutorials BT account
  environment: braintree.Environment.Sandbox,
  merchantId: process.env.BT_MERCHANT_ID,
  publicKey: process.env.BT_PUBLIC_KEY,
  privateKey: process.env.BT_PRIVATE_KEY,
});

// Endpoint for access token
router.get("/:customerId?", (req, res) => {
  const getOptions = req.params.customerId ? { customerId: req.params.customerId } : {};
  gateway.clientToken.generate(getOptions)
    .then(response => res.send(response.clientToken))
    .catch(error => res.status(500).send(error.message));
});

// Endpoint for creating a payment method nonce with a token
router.get("/nonce/:nonce", (req, res) => {
  const nonce = req.params.nonce;
  gateway.paymentMethodNonce.create(nonce)
.then((result) => {res.send(result)})
.catch(error => res.status(500).send(error.message));
})

router.post("/", (req, res, next) => {
  const { paymentMethodNonce, deviceData, amount, vault, merchantAccountId } = req.body;
  
  gateway.transaction
    .sale({
      amount: amount,
      ...(merchantAccountId ? { merchantAccountId } : {}),
      deviceData: deviceData,
      paymentMethodNonce: paymentMethodNonce,
      customFields: {
        unique_ticket_number: "Test custom field", 
      },
      descriptor: {
        name: "EDE*", // 22 character limit. Must be 3,7,12 followed by a * and a description of the product
        phone: "",
        url: "", // 13 character limit
      },
      options: {
        submitForSettlement: true,
        //storeInVaultOnSuccess: vault,
        paypal: {
          description: "I need coffee",
        }
      },
    })
    .then((result) => {
      if (result) {
        res.send(result);
      } else {
        res.status(500).send(error);
      }

    })
    .catch(error => res.status(500).send(error.message));
});

// Endpoint for creating a Trustly payment context.
// Trustly is a redirect-based bank payment: the returned approvalUrl is where the buyer authorizes it.
router.post("/lpm-trustly", async (req, res) => {
  try {
    const { givenName, familyName, phoneNumber, email, amount } = req.body;
    const baseUrl = process.env.BASE_URL || req.protocol + "://" + req.get("host");
    const paymentContext = {
      amount: { value: amount, currencyCode: "GBP" },
      type: "TRUSTLY",
      countryCode: "GB",
      returnUrl: baseUrl + "/payment-received",
      cancelUrl: baseUrl + "/cancel",
      payerInfo: { givenName, surname: familyName, phoneNumber, email },
    };
    // The presentment currency comes from the merchant account, so it must be a GBP account
    // (the account default is USD, which Trustly rejects).
    if (!process.env.BT_TRUSTLY_MAID) {
      return res.status(500).send("Set BT_TRUSTLY_MAID in .env to a GBP merchant account id");
    }
    paymentContext.merchantAccountId = process.env.BT_TRUSTLY_MAID;

    const response = await gateway.graphQLClient.query(CREATE_TRUSTLY_CONTEXT, {
      input: { paymentContext },
    });
    if (response.errors && response.errors.length) {
      console.error("Trustly GraphQL error:", JSON.stringify(response.errors, null, 2));
      return res.status(500).send(response.errors[0].message);
    }
    res.send(response.data.createNonInstantLocalPaymentContext.paymentContext.approvalUrl);
  } catch (error) {
    console.error("Trustly payment context error:", error);
    res.status(500).send(error.message);
  }
});

module.exports = router;
