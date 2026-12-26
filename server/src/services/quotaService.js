import { env } from "../config/env.js";
import { User } from "../models/User.js";
import { Document } from "../models/Document.js";
import { AppError } from "../utils/AppError.js";

export function getTodayUtcKey() {
  return new Date().toISOString().slice(0, 10); // YYYY-MM-DD
}

export async function getUserUsage(userId) {
  const today = getTodayUtcKey();
  const [user, docCount] = await Promise.all([
    User.findById(userId).select("dailyQuestionDate dailyQuestionCount").lean(),
    Document.countDocuments({
      userId,
      status: { $in: ["pending", "processing", "ready"] },
    }),
  ]);

  const usedToday = user?.dailyQuestionDate === today ? user.dailyQuestionCount || 0 : 0;

  return {
    questionsUsedToday: usedToday,
    dailyQuestionLimit: env.MAX_QUESTIONS_PER_DAY,
    docCount,
    maxDocsPerUser: env.MAX_DOCS_PER_USER,
  };
}

/**
 * Atomically reserves 1 daily question slot for a user.
 * Prevents concurrent bursts from bypassing the daily Gemini quota.
 */
export async function reserveDailyQuestionQuota(userId) {
  const today = getTodayUtcKey();
  const limit = env.MAX_QUESTIONS_PER_DAY;

  // Reset counter when the UTC day changes
  await User.updateOne(
    { _id: userId, dailyQuestionDate: { $ne: today } },
    { $set: { dailyQuestionDate: today, dailyQuestionCount: 0 } }
  );

  // Atomically increment only if still under limit
  const updated = await User.findOneAndUpdate(
    {
      _id: userId,
      dailyQuestionDate: today,
      dailyQuestionCount: { $lt: limit },
    },
    { $inc: { dailyQuestionCount: 1 } },
    { new: true, projection: "dailyQuestionCount dailyQuestionDate" }
  );

  if (!updated) {
    throw new AppError(
      `Daily limit reached (${limit} questions/day). Please try again tomorrow.`,
      429,
      "DAILY_QUOTA_EXCEEDED"
    );
  }

  return {
    questionsUsedToday: updated.dailyQuestionCount,
    dailyQuestionLimit: limit,
    dateKey: today,
  };
}

/**
 * Refunds 1 reserved slot if an upstream error prevented generating an answer.
 */
export async function refundDailyQuestionQuota(userId, dateKey = getTodayUtcKey()) {
  await User.updateOne(
    { _id: userId, dailyQuestionDate: dateKey, dailyQuestionCount: { $gt: 0 } },
    { $inc: { dailyQuestionCount: -1 } }
  ).catch(() => {});
}
