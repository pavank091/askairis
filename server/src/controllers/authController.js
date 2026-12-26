import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import { z } from "zod";
import { env } from "../config/env.js";
import { User } from "../models/User.js";
import { AppError } from "../utils/AppError.js";
import { asyncHandler } from "../utils/asyncHandler.js";
import { getUserUsage } from "../services/quotaService.js";

const registerSchema = z.object({
  name: z.string().trim().min(2, "Name must be at least 2 characters.").max(80),
  email: z.string().trim().email("Please enter a valid email address.").toLowerCase(),
  password: z
    .string()
    .min(6, "Password must be at least 6 characters.")
    .max(100, "Password is too long."),
});

const loginSchema = z.object({
  email: z.string().trim().email("Please enter a valid email address.").toLowerCase(),
  password: z.string().min(1, "Password is required."),
});

const profileUpdateSchema = z.object({
  name: z.string().trim().min(2, "Name must be at least 2 characters.").max(80).optional(),
  bio: z.string().trim().max(240, "Bio must be 240 characters or less.").optional(),
  phone: z.string().trim().max(30, "Phone must be 30 characters or less.").optional(),
  organization: z
    .string()
    .trim()
    .max(120, "Organization must be 120 characters or less.")
    .optional(),
  location: z.string().trim().max(120, "Location must be 120 characters or less.").optional(),
});

function signToken(user) {
  return jwt.sign(
    { sub: user._id.toString(), email: user.email, name: user.name },
    env.JWT_SECRET,
    { expiresIn: env.JWT_EXPIRES_IN }
  );
}

function serializeUser(user) {
  const profile = user.profile || {};
  return {
    id: user._id.toString(),
    name: user.name,
    email: user.email,
    profile: {
      bio: profile.bio || "",
      phone: profile.phone || "",
      organization: profile.organization || "",
      location: profile.location || "",
    },
    createdAt: user.createdAt,
  };
}

export const register = asyncHandler(async (req, res) => {
  const data = registerSchema.parse(req.body);

  const existing = await User.findOne({ email: data.email });
  if (existing) {
    throw new AppError("An account with this email already exists.", 409, "EMAIL_EXISTS");
  }

  const passwordHash = await bcrypt.hash(data.password, 12);
  const user = await User.create({
    name: data.name,
    email: data.email,
    passwordHash,
  });

  const [token, usage] = [signToken(user), await getUserUsage(user._id)];
  res.status(201).json({ token, user: serializeUser(user), usage });
});

export const login = asyncHandler(async (req, res) => {
  const data = loginSchema.parse(req.body);

  const user = await User.findOne({ email: data.email }).select("+passwordHash");
  if (!user) {
    throw new AppError("Invalid email or password.", 401, "INVALID_CREDENTIALS");
  }

  const valid = await bcrypt.compare(data.password, user.passwordHash);
  if (!valid) {
    throw new AppError("Invalid email or password.", 401, "INVALID_CREDENTIALS");
  }

  const [token, usage] = [signToken(user), await getUserUsage(user._id)];
  res.json({ token, user: serializeUser(user), usage });
});

export const me = asyncHandler(async (req, res) => {
  const user = await User.findById(req.user.id);
  if (!user) {
    throw new AppError("User not found.", 404, "USER_NOT_FOUND");
  }
  const usage = await getUserUsage(user._id);
  res.json({ user: serializeUser(user), usage });
});

export const updateProfile = asyncHandler(async (req, res) => {
  const data = profileUpdateSchema.parse(req.body);
  const user = await User.findById(req.user.id);
  if (!user) {
    throw new AppError("User not found.", 404, "USER_NOT_FOUND");
  }

  if (data.name !== undefined) user.name = data.name;
  user.profile = {
    bio: data.bio !== undefined ? data.bio : user.profile?.bio || "",
    phone: data.phone !== undefined ? data.phone : user.profile?.phone || "",
    organization:
      data.organization !== undefined ? data.organization : user.profile?.organization || "",
    location: data.location !== undefined ? data.location : user.profile?.location || "",
  };

  await user.save();
  const usage = await getUserUsage(user._id);
  res.json({ user: serializeUser(user), usage });
});
