/**
 * @fileoverview Leaderboard API route for fetching user rankings.
 */

import {
  compose,
  withRateLimit,
  withLogging,
  withErrorHandling,
  withOptionalAuth,
  withQueryValidation,
} from "@/lib/api/middleware";
import type { AuthContext } from "@/lib/api/middleware/auth";
import { LeaderboardQuerySchema } from "@/lib/api/schemas";
import { Errors, successResponse } from "@/lib/api/utils/response";
import { getAdminSupabaseClient } from "@/lib/api/supabase";
import {
  getPaginationOffset,
  buildPaginationMeta,
} from "@/lib/api/utils/pagination";
import { LEADERBOARD_DEFAULTS } from "@/constants";
import { Cache } from "@/lib/cache";
import type { Database } from "@/lib/supabase/database.types";
import type { LeaderboardUser } from "@/types/leaderboard";

type LeaderboardTimeFilter = "all" | "week" | "month";
type LeaderboardRow =
  Database["public"]["Functions"]["get_leaderboard"]["Returns"][number];

/**
 * Get start date for time-based filtering
 */
function getFilterStartDate(timeFilter: LeaderboardTimeFilter): string | null {
  if (timeFilter === "all") return null;

  const now = new Date();

  if (timeFilter === "week") {
    const start = new Date(now);
    const day = start.getDay();
    const diffToMonday = (day + 6) % 7;
    start.setDate(start.getDate() - diffToMonday);
    start.setHours(0, 0, 0, 0);
    return start.toISOString();
  }

  const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);
  startOfMonth.setHours(0, 0, 0, 0);
  return startOfMonth.toISOString();
}

function toLeaderboardUser(row: LeaderboardRow): LeaderboardUser {
  return {
    id: row.id,
    rank: row.rank,
    username: row.username || "Anonymous",
    avatar_url: row.avatar_url || null,
    stats: {
      total_sessions: row.total_sessions,
      completed_tasks: row.completed_tasks,
      total_tasks: row.total_tasks,
      streak: row.streak,
      total_focus_time: row.total_focus_time,
      longest_streak: row.longest_streak,
    },
  };
}

/**
 * Fetch one page of the leaderboard, ranked by the database on the requested
 * metric, along with the signed-in user's own rank.
 */
async function getHandler(
  _request: any,
  _context: unknown,
  validatedData: unknown,
  auth: AuthContext | undefined,
) {
  const { page, limit, timeFilter, sortBy } =
    LeaderboardQuerySchema.parse(validatedData);

  // Ensure pagination doesn't exceed limits
  if (page * limit > LEADERBOARD_DEFAULTS.MAX_OFFSET) {
    return Errors.badRequest("Pagination offset too large");
  }

  const offset = getPaginationOffset({ page, limit });
  const userId = auth?.userId;
  const cacheKey = `leaderboard:${sortBy}:${timeFilter}:${page}:${limit}:${userId ?? "guest"}`;

  const { data, pagination } = await Cache.getOrSet(
    cacheKey,
    async () => {
      const { data: rows, error } = await getAdminSupabaseClient().rpc(
        "get_leaderboard",
        {
          p_sort: sortBy,
          p_since: getFilterStartDate(timeFilter as LeaderboardTimeFilter) ?? undefined,
          p_limit: limit,
          p_offset: offset,
          p_user_id: userId,
        },
      );

      if (error) throw error;

      const users = (rows ?? []).map(toLeaderboardUser);
      return {
        data: {
          // The user's own row comes along even when it is on another page
          users: users.filter(
            ({ rank }) => rank > offset && rank <= offset + limit,
          ),
          currentUser: users.find(({ id }) => id === userId) ?? null,
        },
        pagination: buildPaginationMeta(
          { page, limit },
          rows?.[0]?.total_users ?? 0,
        ),
      };
    },
    { ttl: LEADERBOARD_DEFAULTS.SERVER_CACHE_TTL_MS },
  );

  return successResponse(data, { pagination });
}

export const GET = compose(
  withErrorHandling(),
  withLogging(),
  withQueryValidation(LeaderboardQuerySchema),
  withOptionalAuth(),
  withRateLimit("generous"),
)(getHandler);
