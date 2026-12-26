import mongoose from "mongoose";

const profileSchema = new mongoose.Schema(
  {
    bio: { type: String, trim: true, maxlength: 240, default: "" },
    phone: { type: String, trim: true, maxlength: 30, default: "" },
    organization: { type: String, trim: true, maxlength: 120, default: "" },
    location: { type: String, trim: true, maxlength: 120, default: "" },
  },
  { _id: false }
);

const userSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: true,
      trim: true,
      minlength: 2,
      maxlength: 80,
    },
    email: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
      index: true,
    },
    passwordHash: {
      type: String,
      required: true,
      select: false,
    },
    profile: {
      type: profileSchema,
      default: () => ({}),
    },
    // Lightweight per-user daily AI quota tracking (protects Gemini free tier once deployed)
    dailyQuestionDate: {
      type: String,
      default: null,
    },
    dailyQuestionCount: {
      type: Number,
      default: 0,
      min: 0,
    },
  },
  { timestamps: true }
);

export const User = mongoose.model("User", userSchema);
