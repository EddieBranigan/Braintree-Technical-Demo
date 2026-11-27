const express = require('express');
var path = require('path');
require('dotenv').config({ path: path.join(__dirname, '.env') });
const app = express();
const checkout = require('./routes/checkout');
const webhooks = require('./routes/webhooks');
const { json, urlencoded } = require('body-parser');
app.set('view engine', 'ejs');
app.set('views', path.join(__dirname, 'views'));
app.set('trust proxy', 1);
app.use(json());
app.use(urlencoded({ extended: false }));
app.use(express.static(path.join(__dirname, 'public')));
app.use('/checkout', checkout);
app.use('/webhooks', webhooks);
app.get('/', (req, res) => { res.render('pages/index') })
app.get('/drop-in', (req, res) => { res.render('pages/drop-in') })
app.get('/editFI', (req, res) => { res.render('pages/editFI') })
app.get('/hosted-fields', (req, res) => { res.render('pages/hosted-fields') })
app.get('/complete', (req, res) => { res.render('pages/complete') })
app.get('/payment-received', (req, res) => { res.render('pages/payment-received') })
app.get('/order-received', (req, res) => { res.render('pages/order-received') })
app.get('/cancel', (req, res) => { res.render('pages/cancel') })
app.get('/paylater', (req, res) => { res.render('pages/paylater') })
app.get('/gpay', (req, res) => { res.render('pages/gpay') })
app.get('/applepay', (req, res) => { res.render('pages/applepay') })
app.get('/lpm', (req, res) => { res.render('pages/lpm') })
app.get('/trustly', (req, res) => { res.render('pages/trustly') })
app.get('/general-checkout', (req, res) => { res.render('pages/general-checkout') })
app.get('/general-basket', (req, res) => { res.render('pages/general-basket') })
const PORT = process.env.PORT || 3000;
app.listen(PORT, () => { console.log(`App listening on port ${PORT}`) })

module.exports = app;