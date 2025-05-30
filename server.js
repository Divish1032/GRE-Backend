require("dotenv").config();
const express = require("express");
const cors = require("cors");
const axios = require("axios");
const admin = require("firebase-admin");
const { FieldValue } = require("firebase-admin/firestore");
const swaggerUi = require("swagger-ui-express");
const swaggerSpec = require("./swagger");

// --- Firebase Initialization ---
const serviceAccountKeyString = process.env.FIREBASE_SERVICE_ACCOUNT_KEY;

if (!serviceAccountKeyString) {
  console.error(
    "Error: FIREBASE_SERVICE_ACCOUNT_KEY environment variable is not set."
  );
  process.exit(1);
}

try {
  const serviceAccount = JSON.parse(serviceAccountKeyString);
  admin.initializeApp({
    credential: admin.credential.cert(serviceAccount),
  });
} catch (error) {
  console.error(
    "Error initializing Firebase Admin SDK or parsing service account key:",
    error
  );
  process.exit(1);
}

const db = admin.firestore();

const app = express();
app.use(cors());
app.use(express.json());

// --- SWAGGER UI ---
app.use(
  "/api-docs",
  swaggerUi.serve,
  swaggerUi.setup(swaggerSpec, { explorer: true })
);

// Call the Gemini API
const GEMINI_API_KEY = process.env.GEMINI_API_KEY;
const GEMINI_URL = process.env.GEMINI_URL;

// Authorization middleware: verify Firebase ID token
async function authenticate(req, res, next) {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith("Bearer ")) {
    return res
      .status(401)
      .json({ error: "Missing or invalid Authorization header" });
  }
  const idToken = authHeader.split(" ")[1];
  try {
    const decodedToken = await admin.auth().verifyIdToken(idToken);
    req.user = decodedToken;
    next();
  } catch (err) {
    console.error("Error verifying Firebase ID token:", err);
    return res.status(401).json({ error: "Unauthorized" });
  }
}

/**
 * @swagger
 * /getFlashcard:
 *   post:
 *     summary: Get or generate a single flashcard
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required:
 *               - word
 *               - country
 *             properties:
 *               word:
 *                 type: string
 *               country:
 *                 type: string
 *     responses:
 *       '200':
 *         description: flashcard returned
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 source:
 *                   type: string
 *                 word:
 *                   type: string
 *                 meaning:
 *                   type: string
 *                 sentences:
 *                   type: array
 *                   items:
 *                     type: string
 *                 mnemonic:
 *                   type: string
 */
app.post("/getFlashcard", async (req, res) => {
  try {
    const { word, country } = req.body;
    if (!word || !country) {
      return res.status(400).json({
        error: "Missing one of: word, country",
      });
    }

    // Construct deterministic Firestore document ID
    const docId = `${word.trim().toLowerCase()}-${country
      .trim()
      .toLowerCase()}`;
    const docRef = db.collection("meanings").doc(docId);
    const snap = await docRef.get();
    if (snap.exists) {
      return res.json({ source: "cache", ...snap.data() });
    }

    const dynamicPrompt = `
    You are an expert GRE tutor, highly skilled at explaining complex vocabulary in a simple, relatable, and memorable way.
    **Your task is to provide the meaning, two example sentences, and a mnemonic for the GRE word "${word}".**
    **Output Format (Strict - MUST be JSON):**
    \`\`\`json
    {
    "meaning": "string",
    "sentences": ["string", "string"],
    "mnemonic": "string"
    }
    \`\`\`
    **Instructions for Content Generation:**
    1.  **Meaning:**
        * Provide a concise, clear definition using only simple English words. Avoid complex vocabulary.
    2.  **Example Sentences (Exactly two):**
        * Each sentence must tell the user to **picture**, **visualize**, or **imagine** a specific scenario.
        * The scenarios should be highly relatable to a 20-30 year old audience** from **${country}**.
        * Integrate relevant references from popular web series, songs, movies, actors, or sports that are widely popular among 20-30 year-olds in ${country}.
        * **Do NOT start any sentence with "In ${country}"**.
        * Use simple English words in the sentences with max 25 words per sentence. 
    3.  **Mnemonic:**
        * Create a memorable mnemonic using simple English words with short story which can be understood by a 8 year old kid.
    **Produce only the JSON object.**
    `.trim();

    const aiResponse = await axios.post(
      `${GEMINI_URL}?key=${GEMINI_API_KEY}`,
      {
        contents: [
          {
            parts: [{ text: dynamicPrompt }],
          },
        ],
      },
      {
        headers: { "Content-Type": "application/json" },
      }
    );

    // Extract raw text from the API response
    const rawText = aiResponse.data?.candidates?.[0]?.content?.parts?.[0]?.text;
    if (!rawText) {
      throw new Error("No output from Gemini API");
    }

    // Extract JSON object between the first '{' and last '}'
    const match = rawText.match(/({[\s\S]*})/);
    if (!match) {
      throw new Error("No JSON object found in model output");
    }
    const jsonString = match[1].trim();

    // Parse the cleaned JSON
    let payload;
    try {
      payload = JSON.parse(jsonString);
    } catch (err) {
      throw err;
    }

    // Record and save to Firestore
    const record = {
      word,
      country,
      meaning: payload.meaning,
      sentences: payload.sentences,
      mnemonic: payload.mnemonic,
      createdAt: FieldValue.serverTimestamp(),
    };
    await docRef.set(record);

    return res.json({
      source: "ai",
      gptModel: "gemma-3n-e4b-it",
      ...record,
    });
  } catch (err) {
    console.error("Error in /getFlashcard:", err);
    return res.status(500).json({ error: err.message || err.toString() });
  }
});

/**
 * @swagger
 * /getFlashcards:
 *   post:
 *     summary: Batch get/generate up to 10 flashcards
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required:
 *               - words
 *               - country
 *             properties:
 *               words:
 *                 type: array
 *                 items:
 *                   type: string
 *                 maxItems: 10
 *               country:
 *                 type: string
 *     responses:
 *       '200':
 *         description: list of flashcards
 *         content:
 *           application/json:
 *             schema:
 *               type: array
 *               items:
 *                 $ref: '#/components/schemas/Flashcard'
 *
 * components:
 *   schemas:
 *     Flashcard:
 *       type: object
 *       properties:
 *         source:
 *           type: string
 *         word:
 *           type: string
 *         meaning:
 *           type: string
 *         sentences:
 *           type: array
 *           items:
 *             type: string
 *         mnemonic:
 *           type: string
 */
app.post("/getFlashcards", async (req, res) => {
  try {
    const { words, country } = req.body;
    if (
      !Array.isArray(words) ||
      !country ||
      words.some((w) => typeof w !== "string")
    ) {
      return res
        .status(400)
        .json({
          error: "Request must include words: [string], country: string",
        });
    }
    if (words.length > 10) {
      return res
        .status(400)
        .json({ error: "You can request up to 10 words at a time" });
    }

    const normalized = words.map((w) => w.trim());
    const countryKey = country.trim().toLowerCase();
    // 1) check cache in parallel
    const docRefs = normalized.map((w) =>
      db.collection("meanings").doc(`${w.toLowerCase()}-${countryKey}`)
    );
    const snaps = await Promise.all(docRefs.map((d) => d.get()));

    // collect cached results
    const results = {};
    snaps.forEach((snap, i) => {
      if (snap.exists) {
        results[normalized[i]] = { source: "cache", ...snap.data() };
      }
    });

    // 2) which words need AI
    const toFetch = normalized.filter((w) => !results[w]);
    if (toFetch.length) {
      // build a single Gemini prompt for all missing words
      const dynamicPrompt = `
      You are an expert GRE tutor, highly skilled at explaining complex vocabulary in a simple, relatable, and memorable way.
      **Your task is to provide the meaning, two example sentences, and a mnemonic for each of the GRE words in this list:**
      ${JSON.stringify(toFetch)}
      **Output Format (Strict - MUST be JSON array):**
      \`\`\`json
      [
        {
          "word": "string",
          "meaning": "string",
          "sentences": ["string","string"],
          "mnemonic": "string"
        },
        …
      ]
      \`\`\`
      **Instructions for Content Generation:**
      1.  **Meaning:**
          * Provide a concise, clear definition using only simple English words. Avoid complex vocabulary.
      2.  **Example Sentences (Exactly two):**
          * Each sentence must tell the user to **picture**, **visualize**, or **imagine** a specific scenario.
          * The scenarios should be highly relatable to a 20-30 year old audience** from **${country}**.
          * Integrate relevant references from popular web series, songs, movies, actors, or sports that are widely popular among 20-30 year-olds in ${country}.
          * **Do NOT start any sentence with "In ${country}"**.
          * Use simple English words in the sentences with max 25 words per sentence. 
      3.  **Mnemonic:**
          * Create a memorable mnemonic using simple English words with short story which can be understood by a 8 year old kid.
      **Produce only the JSON object.**
      `.trim();

      const aiResponse = await axios.post(
        `${GEMINI_URL}?key=${GEMINI_API_KEY}`,
        {
          contents: [{ parts: [{ text: dynamicPrompt }] }],
        },
        { headers: { "Content-Type": "application/json" } }
      );

      const raw = aiResponse.data?.candidates?.[0]?.content?.parts?.[0]?.text;
      if (!raw) throw new Error("No output from Gemini API");

      // pull out the JSON array
      const match = raw.match(/(\[[\s\S]*\])/);
      if (!match) throw new Error("No JSON array found in model output");

      const aiCards = JSON.parse(match[1]);
      // save each back to Firestore
      await Promise.all(
        aiCards.map(async (card) => {
          const w = card.word.trim();
          const docId = `${w.toLowerCase()}-${countryKey}`;
          const record = {
            word: w,
            country,
            meaning: card.meaning,
            sentences: card.sentences,
            mnemonic: card.mnemonic,
            createdAt: FieldValue.serverTimestamp(),
          };
          await db.collection("meanings").doc(docId).set(record);
          results[w] = {
            source: "ai",
            gptModel: "gemma-3n-e4b-it",
            ...record,
          };
        })
      );
    }

    // 3) return in the original order
    const responseList = normalized.map((w) => results[w]);
    return res.json(responseList);
  } catch (err) {
    console.error("Error in /getFlashcards:", err);
    return res.status(500).json({ error: err.message || String(err) });
  }
});


// Start the server
const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
  console.log(`💡 GRE flashcard API listening on port ${PORT}`);
  console.log(`📚 Swagger UI at http://localhost:${PORT}/api-docs`);
});
