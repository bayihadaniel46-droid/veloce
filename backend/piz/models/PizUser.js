const mongoose = require("mongoose");

const schema = new mongoose.Schema({
  username: { type: String, required: true, trim: true, minlength: 3, maxlength: 30, unique: true },
  email: { type: String, required: true, trim: true, lowercase: true, maxlength: 254, unique: true },
  passwordSalt: { type: String, required: true, select: false },
  passwordHash: { type: String, required: true, select: false },
  status: { type: String, enum: ["active", "suspended"], default: "active", index: true },
}, { timestamps: true, versionKey: false });

module.exports = mongoose.models.PizUser || mongoose.model("PizUser", schema);
