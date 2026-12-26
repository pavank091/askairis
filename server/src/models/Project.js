import mongoose from "mongoose";

const projectSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    name: {
      type: String,
      required: true,
      trim: true,
      minlength: 1,
      maxlength: 60,
    },
    color: {
      type: String,
      default: "indigo",
      enum: ["indigo", "violet", "sky", "emerald", "amber", "rose", "slate"],
    },
    documentIds: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: "Document",
      },
    ],
  },
  { timestamps: true }
);

projectSchema.index({ userId: 1, updatedAt: -1 });

export const Project = mongoose.model("Project", projectSchema);
