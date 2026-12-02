const express = require('express');
const braintree = require('braintree');
require('dotenv').config();

const router = express.Router();

const gateway = new braintree.BraintreeGateway({
  environment: braintree.Environment.Sandbox,
  merchantId: process.env.BT_MERCHANT_ID,
  publicKey: process.env.BT_PUBLIC_KEY,
  privateKey: process.env.BT_PRIVATE_KEY,
});

// In-memory store only: cleared on restart / free-tier spin-down.
const MAX_EVENTS = 100;
const events = [];
let counter = 0;

// Pulls the useful fields out of the four local payment webhook kinds (completed, funded, expired, reversed).
function summarizeLocalPayment(n) {
  const lp = n.localPaymentCompleted || n.localPaymentFunded || n.localPaymentExpired || n.localPaymentReversed;
  if (!lp) return undefined;
  const tx = lp.transaction;
  return {
    paymentId: lp.paymentId,
    paymentContextId: lp.paymentContextId,
    payerId: lp.payerId,
    paymentMethodNonce: lp.paymentMethodNonce,
    transaction: tx ? { id: tx.id, status: tx.status, amount: tx.amount, orderId: tx.orderId } : undefined,
  };
}

function addEvent(n, sample) {
  events.unshift({
    id: ++counter,
    receivedAt: new Date().toISOString(),
    sample: !!sample,
    kind: n.kind,
    timestamp: n.timestamp,
    subject: n.subject,
    localPayment: summarizeLocalPayment(n),
  });
  if (events.length > MAX_EVENTS) events.length = MAX_EVENTS;
}

// Page, plus the Braintree destination-URL verification (GET with bt_challenge).
router.get('/', (req, res) => {
  if (req.query.bt_challenge) {
    try {
      return res.status(200).send(gateway.webhookNotification.verify(req.query.bt_challenge));
    } catch (err) {
      return res.status(400).send(err.message);
    }
  }
  res.render('pages/webhooks');
});

router.get('/events', (req, res) => res.json(events));

// Real notifications from Braintree.
router.post('/', async (req, res) => {
  try {
    const n = await gateway.webhookNotification.parse(req.body.bt_signature, req.body.bt_payload);
    addEvent(n, false);
    res.sendStatus(200);
  } catch (err) {
    console.error('Webhook parse failed:', err.message);
    res.status(400).send(err.message);
  }
});

// Generate a sample notification from the page for demo purposes.
router.post('/sample', async (req, res) => {
  try {
    const kinds = braintree.WebhookNotification.Kind;
    const kind = kinds[req.body.kind] || kinds.Check;
    const sample = await gateway.webhookTesting.sampleNotification(kind, 'sample_id');
    const n = await gateway.webhookNotification.parse(sample.bt_signature, sample.bt_payload);
    addEvent(n, true);
    res.sendStatus(200);
  } catch (err) {
    console.error('Sample webhook failed:', err.message);
    res.status(500).send(err.message);
  }
});

router.post('/clear', (req, res) => {
  events.length = 0;
  res.sendStatus(200);
});

module.exports = router;
