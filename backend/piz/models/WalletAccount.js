const mongoose = require("mongoose");

const walletAccountSchema = new mongoose.Schema({
  userId: { type: mongoose.Schema.Types.ObjectId, required: true, unique: true, index: true },
  username: { type: String, required: true, trim: true, maxlength: 30, index: true },
  balanceVersion: { type: Number, default: 0 },
  transferLockUntil: { type: Date, default: null },
  linkedAt: { type: Date, default: Date.now }
}, { timestamps: true, versionKey: false });

walletAccountSchema.index({ username: 1 });
module.exports = mongoose.model("WalletAccount", walletAccountSchema);
