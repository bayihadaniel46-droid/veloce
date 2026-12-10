const mongoose = require("mongoose");

const attendeeSchema = new mongoose.Schema({
  debate: { type: mongoose.Schema.Types.ObjectId, ref: "Debate", required: true },
  user: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
  sticker: { type: String, maxlength: 8, default: "🎙️" },
  allowTranscription: { type: Boolean, default: false },
  speakerStatus: { type: String, enum: ["none", "pending", "approved", "rejected"], default: "none" },
  speakerMessage: { type: String, trim: true, maxlength: 500, default: "" },
  joinedAt: { type: Date, default: Date.now },
  lastSeenAt: { type: Date, default: Date.now, index: true },
  leftAt: { type: Date, default: null }
}, { timestamps: true, versionKey: false });

attendeeSchema.index({ debate: 1, user: 1 }, { unique: true });
attendeeSchema.index({ debate: 1, lastSeenAt: -1 });

module.exports = mongoose.model("DebateAttendee", attendeeSchema);
