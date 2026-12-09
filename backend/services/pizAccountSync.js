const User = require("../models/User");

const syncLinkedPizWallet = async (userId, { balanceUnits, required = false } = {}) => {
  const user = await User.findById(userId).select("_id username activeSeconds pizAccountId pizBalanceUnits");
  if (!user?.pizAccountId) return null;

  let localBalanceUnits = Number(balanceUnits);
  if (!Number.isSafeInteger(localBalanceUnits) || localBalanceUnits < 0) {
    const { getPizActivity } = require("./pizEconomy");
    const activity = await getPizActivity(user._id, user.activeSeconds || 0);
    localBalanceUnits = Number(activity.pizBalanceUnits);
  }
  if (!Number.isSafeInteger(localBalanceUnits) || localBalanceUnits < 0) {
    throw new Error("Le solde PIZ de Veloce est invalide.");
  }

  const apiUrl = String(process.env.PIZ_API_URL || "").replace(/\/$/, "");
  const serviceKey = process.env.PIZ_SERVICE_KEY || "";
  if (!apiUrl || !serviceKey) {
    const error = new Error("La synchronisation PIZ n’est pas configurée.");
    if (required) throw error;
    console.error(error.message);
    return null;
  }

  try {
    const response = await fetch(`${apiUrl}/api/wallet/internal/veloce/reconcile`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-piz-service-key": serviceKey },
      body: JSON.stringify({
        pizUserId: String(user.pizAccountId),
        veloceUserId: String(user._id),
        username: user.username,
        localBalanceUnits
      }),
      signal: AbortSignal.timeout(10000)
    });
    const result = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(result.message || "Le portefeuille PIZ n’a pas pu être synchronisé.");

    const synchronizedBalanceUnits = Number(result.availableBalanceUnits ?? result.balanceUnits);
    if (!Number.isSafeInteger(synchronizedBalanceUnits) || synchronizedBalanceUnits < 0) {
      throw new Error("PIZ a renvoyé un solde invalide.");
    }
    await User.updateOne(
      { _id: user._id, pizAccountId: user.pizAccountId },
      { $set: { pizBalanceUnits: synchronizedBalanceUnits } }
    );
    return {
      pizAccountId: String(user.pizAccountId),
      balanceUnits: synchronizedBalanceUnits,
      balance: synchronizedBalanceUnits / 1000000,
      marketplaceToken: typeof result.marketplaceToken === "string" ? result.marketplaceToken : "",
      pizSessionToken: typeof result.pizSessionToken === "string" ? result.pizSessionToken : ""
    };
  } catch (error) {
    if (required) throw error;
    console.error("Synchronisation automatique PIZ impossible :", error.message);
    return null;
  }
};

module.exports = { syncLinkedPizWallet };
