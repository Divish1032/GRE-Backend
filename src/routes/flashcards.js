// routes/flashcards.js
const express = require("express");
const router = express.Router();
const authenticate = require("../middleware/auth");
const { getFlashcards } = require("../controllers/flashcardsController");
const { deleteAccount } = require("../controllers/deleteAccountController");

/**
 * @swagger
 * tags:
 *   - name: Flashcards
 *     description: Operations for generating / retrieving GRE flashcards
 *
 * components:
 *   securitySchemes:
 *     firebase:
 *       type: http
 *       scheme: bearer
 *       bearerFormat: JWT
 *
 *   schemas:
 *     GetFlashcardsRequest:
 *       type: object
 *       required: [words, country]
 *       properties:
 *         words:
 *           type: array
 *           description: List of GRE words (1 – 10)
 *           minItems: 1
 *           maxItems: 10
 *           items:
 *             type: string
 *             example: abate
 *         country:
 *           type: string
 *           description: Country used to localise examples
 *           example: India
 *         model:
 *           type: string
 *           description: Override the LLM model (optional)
 *           enum:
 *             - gemma-3n-e4b-it
 *             - gemini-1.5-flash-8b
 *             - gemini-2.0-flash-lite
 *     Flashcard:
 *       type: object
 *       properties:
 *         word:
 *           type: string
 *           example: abate
 *         source:
 *           type: string
 *           enum: [cache, ai]
 *           example: ai
 *         meaning:
 *           type: string
 *           example: to become less intense
 *         custom_meaning:
 *           type: string
 *           example: calm down, chill out
 *         sentences:
 *           type: array
 *           items:
 *             type: string
 *           example:
 *             - "Picture Mumbai rains that finally abate after hours."
 *             - "Visualize traffic honking fading as the jam abates."
 *             - "Imagine exam stress abating once results are out."
 *     Error:
 *       type: object
 *       properties:
 *         error:
 *           type: string
 *           example: Request body must include ...
 *
 * /getFlashcards:
 *   post:
 *     summary: Generate or fetch GRE flashcards
 *     description: >
 *       Accepts up to 10 GRE words and returns a flashcard for each.
 *       If a word–country pair already exists in Firestore, the cached
 *       version is served; otherwise content is generated via a Gemini model
 *       and cached for future calls.
 *     tags: [Flashcards]
 *     security:
 *       - firebase: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             $ref: '#/components/schemas/GetFlashcardsRequest'
 *           example:
 *             words: ["abate", "cacophony"]
 *             country: "India"
 *             model: "gemini-2.0-flash-lite"
 *     responses:
 *       '200':
 *         description: An array of flashcards (cache + AI)
 *         content:
 *           application/json:
 *             schema:
 *               type: array
 *               items:
 *                 $ref: '#/components/schemas/Flashcard'
 *       '400':
 *         description: Bad request – validation failed
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Error'
 *       '401':
 *         description: Missing or invalid Firebase ID token
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Error'
 *       '500':
 *         description: Internal server / LLM failure
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Error'
 *
 *     x-codeSamples:
 *       - lang: cURL
 *         label: Example request
 *         source: |
 *           curl -X POST http://localhost:3000/getFlashcards \
 *             -H "Authorization: Bearer <FIREBASE_ID_TOKEN>" \
 *             -H "Content-Type: application/json" \
 *             -d '{
 *                   "words": ["abate", "cacophony"],
 *                   "country": "India"
 *                 }'
 */
router.post("/getFlashcards", getFlashcards);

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
