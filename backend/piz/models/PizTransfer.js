const mongoose = require("mongoose");

// One document is the atomic source of truth for a PIZ transfer. Keeping the
// debit, recipient credit and treasury fee together also works on standalone
// MongoDB instances that do not support multi-document transactions.
const pizTransferSchema = new mongoose.Schema({
  _id: { type: String },
  senderUserId: { type: mongoose.Schema.Types.ObjectId, required: true, index: true },
  recipientUserId: { type: mongoose.Schema.Types.ObjectId, required: true, index: true },
  treasuryUserId: { type: mongoose.Schema.Types.ObjectId, required: true },
  senderUsername: { type: String, required: true },
  recipientUsername: { type: String, required: true },
  amount: { type: Number, required: true, min: 0 },
  netPiz: { type: Number, required: true, min: 0 },
  feePiz: { type: Number, required: true, min: 0 },
  commissionPercent: { type: Number, required: true },
  status: { type: String, enum: ["posted"], default: "posted", index: true }
}, { timestamps: true, versionKey: false });

module.exports = mongoose.model("PizTransfer", pizTransferSchema);
