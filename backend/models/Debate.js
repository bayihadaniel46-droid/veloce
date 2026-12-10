const mongoose = require("mongoose");

const debateSchema = new mongoose.Schema({
  theme: { type: String, required: true, trim: true, maxlength: 140 },
  description: { type: String, trim: true, maxlength: 1000, default: "" },
  host: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, index: true },
  startsAt: { type: Date, required: true, index: true },
  durationMinutes: { type: Number, required: true, min: 15, max: 240, default: 60 },
  format: { type: String, enum: ["audio", "video"], default: "video" },
  status: { type: String, enum: ["scheduled", "live", "ended", "cancelled"], default: "scheduled", index: true },
  roomName: { type: String, required: true, unique: true, select: false },
  transcriptionEnabled: { type: Boolean, default: false },
  reactionCount: { type: Number, default: 0, min: 0 },
  questionCount: { type: Number, default: 0, min: 0 },
  viewCount: { type: Number, default: 0, min: 0 },
  recordingUrl: { type: String, trim: true, maxlength: 2048, default: "" }
}, { timestamps: true, versionKey: false });

debateSchema.index({ status: 1, startsAt: 1 });

module.exports = mongoose.model("Debate", debateSchema);
