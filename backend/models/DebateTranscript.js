const mongoose = require("mongoose");

const transcriptSchema = new mongoose.Schema({
  debate: { type: mongoose.Schema.Types.ObjectId, ref: "Debate", required: true, index: true },
  speaker: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
  messageId: { type: String, required: true, maxlength: 120 },
  speakerName: { type: String, trim: true, maxlength: 60, default: "Participant" },
  language: { type: String, trim: true, maxlength: 12, default: "fr" },
  content: { type: String, required: true, trim: true, maxlength: 1200 }
}, { timestamps: true, versionKey: false });

transcriptSchema.index({ debate: 1, speaker: 1, messageId: 1 }, { unique: true });
transcriptSchema.index({ debate: 1, createdAt: -1 });

module.exports = mongoose.model("DebateTranscript", transcriptSchema);
