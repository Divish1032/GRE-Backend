// controllers/flashcardsController.js
const axios = require("axios");
const { FieldValue } = require("firebase-admin/firestore");
const { db } = require("../config/firebase");
const path = require("path");
const fs = require("fs");

const GEMINI_API_KEY = process.env.GEMINI_API_KEY;
const GEMINI_URL = process.env.GEMINI_URL;

// Load GRE words dictionary once at startup
let greWordsDictionary = {};
try {
  const greWordsPath = path.join(__dirname, "../../dictionary/gre_words.json");
  const greWordsData = JSON.parse(fs.readFileSync(greWordsPath, "utf-8"));
  greWordsDictionary = greWordsData.reduce((acc, item) => {
    acc[item.word.toLowerCase()] = item.meaning;
    return acc;
  }, {});
  console.log(`Loaded ${Object.keys(greWordsDictionary).length} GRE words into dictionary`);
} catch (error) {
  console.error("Failed to load GRE words dictionary:", error.message);
}

/**
 * POST /getFlashcards
 * Core business logic (unchanged from your original file).
 */
async function getFlashcards(req, res) {
  try {
    let { words, country, model } = req.body;

    country = country.replace(/^country_/, "");

    const MODEL_LIST = [
      "gemma-3n-e4b-it",
      "gemini-1.5-flash-8b",
      "gemini-2.0-flash-lite",
    ];

    if (!MODEL_LIST.includes(model)) model = "gemini-2.0-flash-lite";

    if (
      !words ||
      !Array.isArray(words) ||
      words.length === 0 ||
      words.length > 10 ||
      !country
    ) {
      return res.status(400).json({
        error: "Invalid request body",
        message: "Please provide valid request parameters",
        required: {
          words: "Non-empty array of 1-10 strings",
          country: "Non-empty string"
        },
        optional: {
          model: `One of: ${MODEL_LIST.join(", ")}`
        }
      });
    }
    
    const normalized = [...new Set(words.map((w) => w.trim().toLowerCase()))];
    const countryKey = country.trim().toLowerCase();
    const docRefs = normalized.map((w) =>
      db.collection("meanings").doc(`${w.toLowerCase()}-${countryKey}`)
    );
    const snaps = await Promise.all(docRefs.map((d) => d.get()));

    const results = {};
    snaps.forEach((snap, i) => {
      if (snap.exists) {
        results[normalized[i]] = { source: "cache", ...snap.data() };
      }
    });

    const toFetch = normalized.filter((w) => !results[w]);

    if (toFetch.length) {
      // Build word definitions from dictionary
      const wordDefinitions = toFetch.map(word => {
        const meaning = greWordsDictionary[word.toLowerCase()];
        return { word, meaning: meaning || "NOT_FOUND" };
      }).filter(item => item.meaning !== "NOT_FOUND");

      if (wordDefinitions.length === 0) {
        // None of the words exist in GRE dictionary
        const ordered = normalized.map((w) => results[w]);
        const notNullResult = ordered.filter((c) => c);
        console.log('No words exists in the GRE dictionary');
        
        return res.json(notNullResult);
      }

      const dynamicPrompt = `You are a GRE vocabulary expert creating effective flashcards for exam preparation.

TASK: Generate flashcard data for each word below. Use ONLY the provided dictionary meanings.

WORD DATA:
${wordDefinitions.map(wd => `- "${wd.word}": ${wd.meaning}`).join('\n')}

OUTPUT FORMAT: Return a valid JSON array with NO markdown fences or extra text.

Each object must have these exact keys:
{
  "word": "the word exactly as provided",
  "meaning": "the EXACT meaning provided above - DO NOT modify or rephrase",
  "custom_meaning": "simplified explanation in ≤25 words for 20-30 year olds in ${country}",
  "sentences": ["sentence1", "sentence2", "sentence3"]
}

SENTENCE RULES (create exactly 3):
- Start each with: "Picture", "Visualize", or "Imagine"
- Maximum 25 words per sentence
- Use simple English (8th grade reading level)
- Create relatable scenarios for 20-30 year olds in ${country}
- Include local pop-culture references (movies, shows, sports, music)
- NEVER start with "In ${country}"
- Use the word naturally in context

CONSTRAINTS:
- Use only ASCII characters
- Return data ONLY for words in the list above
- Preserve exact meanings from the word data
- Ensure valid JSON (no trailing commas)
- Focus on GRE exam preparation context`.trim();

      const aiResponse = await axios.post(
        `${GEMINI_URL}/${model}:generateContent?key=${GEMINI_API_KEY}`,
        { contents: [{ parts: [{ text: dynamicPrompt }] }] },
        { headers: { "Content-Type": "application/json" } }
      );

      const raw = aiResponse.data?.candidates?.[0]?.content?.parts?.[0]?.text;
      if (!raw) throw new Error("No output from Gemini API");

      const match = raw.match(/(\[[\s\S]*\])/);
      console.log("------", match);

      if (!match) throw new Error("No JSON array found in model output");

      const aiCards = JSON.parse(match[1]);

      await Promise.all(
        aiCards.map(async (card) => {
          const w = card.word.trim().toLowerCase();
          const docId = `${w.toLowerCase()}-${countryKey}`;
          const record = {
            word: w,
            country,
            meaning: card.meaning,
            custom_meaning: card.custom_meaning,
            sentences: card.sentences,
            createdAt: FieldValue.serverTimestamp(),
          };
          db.collection("meanings").doc(docId).set(record);
          results[w] = { source: "ai", gptModel: model, ...record };
        })
      );
    }

    const ordered = normalized.map((w) => results[w]);
    const notNullResult = ordered.filter((c) => c);
    return res.json(notNullResult);
  } catch (err) {
    console.error("Error in /getFlashcards:", err);
    return res.status(500).json({ error: err.message || String(err) });
  }
}

module.exports = { getFlashcards };