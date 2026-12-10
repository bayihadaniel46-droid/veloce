const mongoose = require("mongoose");

const debateCommentSchema = new mongoose.Schema({
  debate: { type: mongoose.Schema.Types.ObjectId, ref: "Debate", required: true, index: true },
  author: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
  content: { type: String, required: true, trim: true, maxlength: 1000 }
}, { timestamps: true, versionKey: false });

debateCommentSchema.index({ debate: 1, createdAt: -1 });

module.exports = mongoose.model("DebateComment", debateCommentSchema);
