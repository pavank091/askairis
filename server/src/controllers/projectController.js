import mongoose from "mongoose";
import { z } from "zod";
import { Project } from "../models/Project.js";
import { Conversation } from "../models/Conversation.js";
import { Document } from "../models/Document.js";
import { AppError } from "../utils/AppError.js";
import { asyncHandler } from "../utils/asyncHandler.js";

const ALLOWED_COLORS = ["indigo", "violet", "sky", "emerald", "amber", "rose", "slate"];

const createProjectSchema = z.object({
  name: z.string().trim().min(1, "Project name is required.").max(60),
  color: z.enum(ALLOWED_COLORS).optional().default("indigo"),
  documentIds: z.array(z.string()).max(20).optional().default([]),
});

const updateProjectSchema = z.object({
  name: z.string().trim().min(1, "Project name cannot be empty.").max(60).optional(),
  color: z.enum(ALLOWED_COLORS).optional(),
  documentIds: z.array(z.string()).max(20).optional(),
});

async function validateOwnedDocIds(userId, documentIds = []) {
  if (!Array.isArray(documentIds) || documentIds.length === 0) return [];
  for (const id of documentIds) {
    if (!mongoose.isValidObjectId(id)) {
      throw new AppError("Invalid document ID in project.", 400, "INVALID_DOCUMENT_ID");
    }
  }
  const owned = await Document.find({
    _id: { $in: documentIds },
    userId,
  }).select("_id");
  return owned.map((d) => d._id);
}

export const listProjects = asyncHandler(async (req, res) => {
  const [projects, counts] = await Promise.all([
    Project.find({ userId: req.user.id }).sort({ updatedAt: -1 }).lean(),
    Conversation.aggregate([
      {
        $match: {
          userId: new mongoose.Types.ObjectId(req.user.id),
          projectId: { $ne: null },
        },
      },
      { $group: { _id: "$projectId", count: { $sum: 1 } } },
    ]),
  ]);

  const countMap = new Map(counts.map((c) => [String(c._id), c.count]));
  res.json({
    projects: projects.map((p) => ({
      ...p,
      chatCount: countMap.get(String(p._id)) || 0,
    })),
  });
});

export const createProject = asyncHandler(async (req, res) => {
  const data = createProjectSchema.parse(req.body);
  const ownedDocIds = await validateOwnedDocIds(req.user.id, data.documentIds);

  const project = await Project.create({
    userId: req.user.id,
    name: data.name,
    color: data.color,
    documentIds: ownedDocIds,
  });

  res.status(201).json({
    project: { ...project.toObject(), chatCount: 0 },
  });
});

export const updateProject = asyncHandler(async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) {
    throw new AppError("Invalid project ID.", 400, "INVALID_PROJECT_ID");
  }
  const data = updateProjectSchema.parse(req.body);
  const project = await Project.findOne({ _id: req.params.id, userId: req.user.id });
  if (!project) {
    throw new AppError("Project not found.", 404, "PROJECT_NOT_FOUND");
  }

  if (data.name !== undefined) project.name = data.name;
  if (data.color !== undefined) project.color = data.color;
  if (data.documentIds !== undefined) {
    project.documentIds = await validateOwnedDocIds(req.user.id, data.documentIds);
  }
  await project.save();

  const chatCount = await Conversation.countDocuments({
    userId: req.user.id,
    projectId: project._id,
  });

  res.json({ project: { ...project.toObject(), chatCount } });
});

export const deleteProject = asyncHandler(async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) {
    throw new AppError("Invalid project ID.", 400, "INVALID_PROJECT_ID");
  }
  const deleted = await Project.findOneAndDelete({
    _id: req.params.id,
    userId: req.user.id,
  });
  if (!deleted) {
    throw new AppError("Project not found.", 404, "PROJECT_NOT_FOUND");
  }

  // Keep conversations intact; just detach them from the deleted project
  await Conversation.updateMany(
    { userId: req.user.id, projectId: deleted._id },
    { $set: { projectId: null } }
  );

  res.json({ message: `Deleted project "${deleted.name}".`, deletedProjectId: deleted._id });
});
