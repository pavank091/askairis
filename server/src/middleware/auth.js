import jwt from "jsonwebtoken";
import { env } from "../config/env.js";
import { AppError } from "../utils/AppError.js";

export function requireAuth(req, _res, next) {
  const header = req.headers.authorization || "";
  if (!header.startsWith("Bearer ")) {
    return next(new AppError("Authentication token required.", 401, "UNAUTHORIZED"));
  }

  const token = header.slice("Bearer ".length).trim();
  if (!token) {
    return next(new AppError("Authentication token missing.", 401, "UNAUTHORIZED"));
  }

  try {
    const payload = jwt.verify(token, env.JWT_SECRET);
    req.user = { id: payload.sub, email: payload.email, name: payload.name };
    return next();
  } catch {
    return next(new AppError("Invalid or expired token. Please log in again.", 401, "TOKEN_INVALID"));
  }
}
