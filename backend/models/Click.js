const mongoose = require("mongoose");

const clickSchema = new mongoose.Schema(
  {
    link: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Link",
      required: true,
      index: true,
    },
    referrer: { type: String, trim: true, maxlength: 300, default: "" },
    device: { type: String, trim: true, maxlength: 30, default: "Desktop" },
    browser: { type: String, trim: true, maxlength: 40, default: "Other" },
    ip: { type: String, trim: true, maxlength: 64, default: "" },
  },
  { timestamps: true }
);

module.exports = mongoose.model("Click", clickSchema);
