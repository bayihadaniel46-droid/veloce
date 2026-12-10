const mongoose = require("mongoose");

const postViewSchema = new mongoose.Schema({
  post: { type: mongoose.Schema.Types.ObjectId, ref: "Post", required: true },
  user: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true }
}, { timestamps: true, versionKey: false });

postViewSchema.index({ post: 1, user: 1 }, { unique: true });

module.exports = mongoose.model("PostView", postViewSchema);
