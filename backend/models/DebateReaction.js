const mongoose = require("mongoose");

const reactionSchema = new mongoose.Schema({
  debate: { type: mongoose.Schema.Types.ObjectId, ref: "Debate", required: true },
  user: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true }
}, { timestamps: true, versionKey: false });

reactionSchema.index({ debate: 1, user: 1 }, { unique: true });

module.exports = mongoose.model("DebateReaction", reactionSchema);
