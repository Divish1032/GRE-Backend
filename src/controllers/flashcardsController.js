// controllers/flashcardsController.js
const axios = require("axios");
const { FieldValue } = require("firebase-admin/firestore");
const { db } = require("../config/firebase");

const GEMINI_API_KEY = process.env.GEMINI_API_KEY;
const GEMINI_URL = process.env.GEMINI_URL;

/**
 * POST /getFlashcards
 * Core business logic (unchanged from your original file).
 */
async function getFlashcards(req, res) {
  try {
    let { words, country, model } = req.body;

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
        error:
          "Request body must include:\n" +
          "  • words: non-empty array of ≤10 strings\n" +
          "  • country: non-empty string\n" +
          "  • model: optional, one of " +
          JSON.stringify(MODEL_LIST),
      });
    }

    const normalized = words.map((w) => w.trim());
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
    console.log(JSON.stringify(toFetch));
    if (toFetch.length) {
      const dynamicPrompt = `
      You are an expert GRE tutor, highly skilled at explaining complex vocabulary in a simple, relatable, and memorable way.  
      Your task is to return, **for every GRE-approved word in this list only →** '${JSON.stringify(
        toFetch
      )}', an object containing its meanings and learner-friendly aids.

      ### Output rules
      1. **Return one valid JSON array — nothing else.** No markdown fences, no commentary.  
      2. Each element **must contain these keys in this exact order**:  
        - 'word'    [the queried word]
        - 'meaning'   [Exact dictionary meaning from Merriam-Webster dictionary with simple english words used which will be helpful in GRE exam] 
        - 'custom_meaning'    [≤ 25 words, relatable to 20-30-year-olds living in ${country}]
        - 'sentences'   [array of exactly 3 strings]

      3. **Reject** any input word not on a standard GRE list by removing that from final response list.

      ### Sentence constraints (all three)
      - Begin with **“Picture”, “Visualize”, or “Imagine”.**  
      - ≤ 25 words each, simple English.  
      - Paint scenarios relatable to a 20-30-year-old in **${country}** and weave in at least one well-known local pop-culture reference (series, song, movie, sport, etc.).  
      - **Do NOT start any sentence with “In ${country}”.**

      ### Global constraints
      - Use only ASCII characters.  
      - Only give me data for the words in the list that I provided.
      - If words have spelling mistake reject that word by removing that from final response list. Don't assume typos.
      - Avoid words above 8th-grade Flesch-Kincaid level in **custom_meaning** and **sentences**.  
      - No trailing commas; ensure 'JSON.parse()' would succeed. If it wouldn't, regenerate internally before responding.

      ### VVV IMPORTANT - 
      Generating text for the following words keep in mind that this is a GRE exam preparation and the user is looking for flashcards to help them learn these words.
      `.trim();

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
          const w = card.word.trim();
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
