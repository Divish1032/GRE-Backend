// middleware/auth.js
const { admin } = require("../config/firebase");

/**
 * Verifies a Firebase ID token passed as a Bearer JWT.
 */
async function authenticate(req, res, next) {
  const header = req.headers.authorization;
  if (!header?.startsWith("Bearer ")) {
    return res
      .status(401)
      .json({ error: "Missing or invalid Authorization header" });
  }

  const idToken = header.split(" ")[1];
  try {
    req.user = await admin.auth().verifyIdToken(idToken);
    return next();
  } catch (err) {
    console.error("Error verifying Firebase ID token:", err);
    return res.status(401).json({ error: "Unauthorized" });
  }
}

module.exports = authenticate;
