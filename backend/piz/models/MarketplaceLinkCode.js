const mongoose = require("mongoose");

const MarketplaceLinkCodeSchema = new mongoose.Schema({
  codeHash: { type: String, required: true, unique: true },
  userId: { type: mongoose.Schema.Types.ObjectId, required: true, index: true },
  expiresAt: { type: Date, required: true, expires: 0 },
}, { timestamps: true });

module.exports = mongoose.models.MarketplaceLinkCode || mongoose.model("MarketplaceLinkCode", MarketplaceLinkCodeSchema);
