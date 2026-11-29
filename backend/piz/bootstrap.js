const mongoose = require("mongoose");
const LedgerEntry = require("./models/LedgerEntry");
const MarketplaceLinkCode = require("./models/MarketplaceLinkCode");
const PizTransfer = require("./models/PizTransfer");
const PizUser = require("./models/PizUser");
const WalletAccount = require("./models/WalletAccount");

async function initializePizLedger() {
  await Promise.all([
    LedgerEntry.init(),
    MarketplaceLinkCode.init(),
    PizTransfer.init(),
    PizUser.init(),
    WalletAccount.init()
  ]);

  const systemAccounts = [
    { userId: "000000000000000000000001", username: "Tresor PIZ" },
    { userId: "000000000000000000000002", username: "Reserve actifs PIZ" },
    { userId: "000000000000000000000003", username: "Reserve revenus PIZ" }
  ];

  for (const account of systemAccounts) {
    await WalletAccount.updateOne(
      { userId: account.userId },
      { $setOnInsert: { username: account.username } },
      { upsert: true }
    );
  }

  await LedgerEntry.updateOne(
    { source: "piz-asset-reserve", idempotencyKey: "initial-reserve-1000-v1" },
    {
      $setOnInsert: {
        userId: new mongoose.Types.ObjectId("000000000000000000000002"),
        kind: "reward",
        amount: 1000,
        description: "Réserve initiale des actifs PIZ",
        status: "posted",
        metadata: { reserve: "assets", initial: true }
      }
    },
    { upsert: true }
  );
}

module.exports = initializePizLedger;
