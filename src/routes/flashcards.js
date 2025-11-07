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
 *     description: GRE vocabulary flashcard generation and retrieval
 *
 * components:
 *   securitySchemes:
 *     firebase:
 *       type: http
 *       scheme: bearer
 *       bearerFormat: JWT
 *       description: Firebase Authentication ID token
 *
 *   schemas:
 *     GetFlashcardsRequest:
 *       type: object
 *       required:
 *         - words
 *         - country
 *       properties:
 *         words:
 *           type: array
 *           description: Array of GRE vocabulary words to generate flashcards for. Duplicate words are automatically removed. Case-insensitive.
 *           minItems: 1
 *           maxItems: 10
 *           items:
 *             type: string
 *             example: aberrant
 *           example: ["aberrant", "abscond", "abstemious"]
 *         country:
 *           type: string
 *           description: Country name for localized examples and cultural references
 *           minLength: 1
 *           example: India
 *         model:
 *           type: string
 *           description: AI model to use for flashcard generation. Defaults to gemini-2.0-flash-lite if not specified or invalid.
 *           default: gemini-2.0-flash-lite
 *           enum:
 *             - gemma-3n-e4b-it
 *             - gemini-1.5-flash-8b
 *             - gemini-2.0-flash-lite
 *
 *     Flashcard:
 *       type: object
 *       required:
 *         - word
 *         - source
 *         - meaning
 *         - custom_meaning
 *         - sentences
 *         - country
 *       properties:
 *         word:
 *           type: string
 *           description: The GRE vocabulary word (lowercase)
 *           example: aberrant
 *         source:
 *           type: string
 *           enum: [cache, ai]
 *           description: Data source - 'cache' if retrieved from database, 'ai' if newly generated
 *           example: ai
 *         meaning:
 *           type: string
 *           description: Official dictionary definition from GRE words database
 *           example: DEVIATING FROM WHAT IS NORMAL
 *         custom_meaning:
 *           type: string
 *           description: Simplified, relatable explanation (max 25 words) for young adults
 *           example: Acting or behaving differently from the usual or expected way
 *         sentences:
 *           type: array
 *           description: Three contextual example sentences with cultural references
 *           minItems: 3
 *           maxItems: 3
 *           items:
 *             type: string
 *           example:
 *             - "Picture a cricket player's aberrant behavior when they suddenly refuse to play for the national team."
 *             - "Visualize your friend's aberrant fashion choice wearing winter coat in Mumbai summer."
 *             - "Imagine finding aberrant results in your exam that don't match your usual performance."
 *         country:
 *           type: string
 *           description: Country for which examples were localized
 *           example: India
 *         gptModel:
 *           type: string
 *           description: AI model used for generation (only present when source is 'ai')
 *           example: gemini-2.0-flash-lite
 *         createdAt:
 *           type: object
 *           description: Firestore server timestamp (only present when source is 'ai')
 *
 *     ValidationError:
 *       type: object
 *       required:
 *         - error
 *         - message
 *         - required
 *       properties:
 *         error:
 *           type: string
 *           example: Invalid request body
 *         message:
 *           type: string
 *           example: Please provide valid request parameters
 *         required:
 *           type: object
 *           properties:
 *             words:
 *               type: string
 *               example: Non-empty array of 1-10 strings
 *             country:
 *               type: string
 *               example: Non-empty string
 *         optional:
 *           type: object
 *           properties:
 *             model:
 *               type: string
 *               example: "One of: gemma-3n-e4b-it, gemini-1.5-flash-8b, gemini-2.0-flash-lite"
 *
 *     Error:
 *       type: object
 *       properties:
 *         error:
 *           type: string
 *           example: Internal server error
 *
 * /getFlashcards:
 *   post:
 *     summary: Generate or retrieve GRE vocabulary flashcards
 *     description: >
 *       Generates comprehensive flashcards for GRE vocabulary words with definitions,
 *       simplified meanings, and culturally relevant example sentences. The API:
 *
 *       - Validates words against the official GRE vocabulary database
 *
 *       - Automatically removes duplicate words (case-insensitive)
 *
 *       - Returns cached flashcards for previously requested word-country pairs
 *
 *       - Generates new flashcards using AI for uncached words
 *
 *       - Uses exact meanings from the GRE dictionary
 *
 *       - Creates localized examples with cultural references
 *
 *       - Caches generated flashcards for future requests
 *
 *
 *       **Performance Note:** Cached responses are instant; AI-generated flashcards
 *       take 2-5 seconds per batch.
 *     tags: [Flashcards]
 *     security:
 *       - firebase: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             $ref: '#/components/schemas/GetFlashcardsRequest'
 *           examples:
 *             basic:
 *               summary: Basic request
 *               value:
 *                 words: ["aberrant", "abscond"]
 *                 country: "India"
 *             withModel:
 *               summary: With model selection
 *               value:
 *                 words: ["aberrant", "abscond", "abstemious"]
 *                 country: "United States"
 *                 model: "gemini-2.0-flash-lite"
 *             duplicates:
 *               summary: Handles duplicates (will be deduplicated)
 *               value:
 *                 words: ["aberrant", "ABERRANT", "aberrant"]
 *                 country: "India"
 *     responses:
 *       '200':
 *         description: Successfully retrieved/generated flashcards
 *         content:
 *           application/json:
 *             schema:
 *               type: array
 *               items:
 *                 $ref: '#/components/schemas/Flashcard'
 *             examples:
 *               success:
 *                 summary: Successful response
 *                 value:
 *                   - word: "aberrant"
 *                     source: "ai"
 *                     meaning: "DEVIATING FROM WHAT IS NORMAL"
 *                     custom_meaning: "Acting differently from what's expected or usual"
 *                     sentences:
 *                       - "Picture a cricket player's aberrant behavior when they suddenly quit mid-tournament."
 *                       - "Visualize your friend's aberrant style wearing heavy jacket in Mumbai's summer heat."
 *                       - "Imagine finding aberrant test scores that don't match your usual performance."
 *                     country: "India"
 *                     gptModel: "gemini-2.0-flash-lite"
 *       '400':
 *         description: Invalid request - validation failed
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ValidationError'
 *             example:
 *               error: "Invalid request body"
 *               message: "Please provide valid request parameters"
 *               required:
 *                 words: "Non-empty array of 1-10 strings"
 *                 country: "Non-empty string"
 *               optional:
 *                 model: "One of: gemma-3n-e4b-it, gemini-1.5-flash-8b, gemini-2.0-flash-lite"
 *       '401':
 *         description: Unauthorized - missing or invalid Firebase authentication token
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Error'
 *             example:
 *               error: "Unauthorized"
 *       '500':
 *         description: Internal server error or AI model failure
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Error'
 *             example:
 *               error: "No output from Gemini API"
 *
 *     x-codeSamples:
 *       - lang: cURL
 *         label: cURL
 *         source: |
 *           curl -X POST https://api.example.com/getFlashcards \
 *             -H "Authorization: Bearer <FIREBASE_ID_TOKEN>" \
 *             -H "Content-Type: application/json" \
 *             -d '{
 *               "words": ["aberrant", "abscond"],
 *               "country": "India",
 *               "model": "gemini-2.0-flash-lite"
 *             }'
 *       - lang: JavaScript
 *         label: JavaScript (Fetch)
 *         source: |
 *           const response = await fetch('https://api.example.com/getFlashcards', {
 *             method: 'POST',
 *             headers: {
 *               'Authorization': `Bearer ${firebaseIdToken}`,
 *               'Content-Type': 'application/json'
 *             },
 *             body: JSON.stringify({
 *               words: ['aberrant', 'abscond'],
 *               country: 'India'
 *             })
 *           });
 *           const flashcards = await response.json();
 *       - lang: Python
 *         label: Python (Requests)
 *         source: |
 *           import requests
 *
 *           response = requests.post(
 *               'https://api.example.com/getFlashcards',
 *               headers={
 *                   'Authorization': f'Bearer {firebase_id_token}',
 *                   'Content-Type': 'application/json'
 *               },
 *               json={
 *                   'words': ['aberrant', 'abscond'],
 *                   'country': 'India'
 *               }
 *           )
 *           flashcards = response.json()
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
