// config/firebase.js
require("dotenv").config();
const admin = require("firebase-admin");

const keyString = process.env.FIREBASE_SERVICE_ACCOUNT_KEY;
if (!keyString) {
  throw new Error("FIREBASE_SERVICE_ACCOUNT_KEY env var is missing!");
}

const serviceAccount = JSON.parse(keyString);
admin.initializeApp({ credential: admin.credential.cert(serviceAccount) });

const db = admin.firestore();

module.exports = { admin, db };
