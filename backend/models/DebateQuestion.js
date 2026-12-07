const mongoose = require("mongoose");

const questionSchema = new mongoose.Schema({
  debate: { type: mongoose.Schema.Types.ObjectId, ref: "Debate", required: true, index: true },
  author: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
  content: { type: String, required: true, trim: true, maxlength: 500 },
  answeredAt: { type: Date, default: null }
}, { timestamps: true, versionKey: false });

questionSchema.index({ debate: 1, createdAt: -1 });

module.exports = mongoose.model("DebateQuestion", questionSchema);
