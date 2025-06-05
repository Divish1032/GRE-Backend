const admin = require("firebase-admin");
const { db } = require("../config/firebase");

/**
 * POST /deleteAccount
 */
async function deleteAccount(req, res) {
  const uid = req.user?.user_id; // set by your auth middleware
  if (uid === null) {
    return res.status(500).json({ error: "Failed to delete account due to invalid token" });
  }
  try {
    await Promise.all([
      db.collection("users").doc(uid).delete(),
      db.collection("user_word_activity").doc(uid).delete(),
      db.collection("user_deck_order").doc(uid).delete(),
    ]);

    // 2) Delete the Firebase Auth user
    await admin.auth().deleteUser(uid);

    return res.status(200).json({ status: true });
  } catch (error) {
    console.error("Error deleting account for", uid, error);
    return res.status(500).json({ error: "Failed to delete account" });
  }
}

module.exports = { deleteAccount };
