const mongoose = require("mongoose");

const ledgerEntrySchema = new mongoose.Schema({
  userId: { type: mongoose.Schema.Types.ObjectId, required: true, index: true },
  kind: { type: String, enum: ["reward", "deposit", "withdrawal", "transfer_in", "transfer_out", "adjustment"], required: true },
  amount: { type: Number, required: true, min: 0 },
  source: { type: String, required: true, maxlength: 40 },
  idempotencyKey: { type: String, required: true, maxlength: 160 },
  description: { type: String, default: "", maxlength: 240 },
  status: { type: String, enum: ["posted", "pending", "rejected"], default: "posted", index: true },
  metadata: { type: mongoose.Schema.Types.Mixed, default: {} }
}, { timestamps: true, versionKey: false });

ledgerEntrySchema.index({ source: 1, idempotencyKey: 1 }, { unique: true });
ledgerEntrySchema.index({ userId: 1, createdAt: -1 });
module.exports = mongoose.model("LedgerEntry", ledgerEntrySchema);
