// routes/flashcards.js
const express = require("express");
const router = express.Router();
const authenticate = require("../middleware/auth");
const { deleteAccount } = require("../controllers/deleteAccountController");


/**
 * @swagger
 * tags:
 *   - name: Users
 *     description: Operations related to user accounts
 *
 * /deleteAccount:
 *   post:
 *     summary: Delete the authenticated user’s account
 *     description: >
 *       Removes the user’s document from Firestore under `users/{uid}`, `user_deck_order/{uid}`, `user_word_activity/{uid}` and then deletes their Firebase Auth account.
 *     tags: [Users]
 *     security:
 *       - firebase: []
 *     responses:
 *       '200':
 *         description: Account deleted successfully
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 status:
 *                   type: boolean
 *                   example: true
 *       '401':
 *         description: Missing or invalid Firebase ID token
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Error'
 *       '500':
 *         description: Internal server error or deletion failure
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Error'
 *     x-codeSamples:
 *       - lang: cURL
 *         label: Example request
 *         source: |
 *           curl -X POST http://localhost:3000/deleteAccount \
 *             -H "Authorization: Bearer <FIREBASE_ID_TOKEN>"
 */
router.post("/deleteAccount", authenticate, deleteAccount);

module.exports = router;
