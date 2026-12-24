/**
 * @fileoverview User search API route, used to find friends by username.
 *
 * Route: /api/users?search=
 */

import {
  compose,
  withAuthRequired,
  withErrorHandling,
  withLogging,
  withQueryValidation,
  withRateLimit,
} from "@/lib/api/middleware";
import type { AuthContext } from "@/lib/api/middleware/auth";
import { SearchUsersQuerySchema } from "@/lib/api/schemas";
import { getUserSupabaseClient } from "@/lib/api/supabase";
import { successResponse } from "@/lib/api/utils/response";

const MAX_RESULTS = 20;

/**
 * Finds other users whose username contains the searched text.
 */
async function getHandler(
  _request: unknown,
  _context: unknown,
  validatedData: unknown,
  auth: AuthContext,
) {
  const { search } = SearchUsersQuerySchema.parse(validatedData);
  // % and _ are wildcards for the database: search them as plain characters
  const pattern = `%${search.replace(/[\\%_]/g, "\\$&")}%`;

  const { data, error } = await getUserSupabaseClient(auth)
    .from("profiles")
    .select("id, username, avatar_url")
    .ilike("username", pattern)
    .neq("id", auth.userId)
    .order("username")
    .limit(MAX_RESULTS);

  if (error) {
    throw new Error("Failed to search users");
  }

  return successResponse(data ?? []);
}

export const GET = compose(
  withErrorHandling(),
  withLogging(),
  withQueryValidation(SearchUsersQuerySchema),
  withAuthRequired(),
  withRateLimit("generous"),
)(getHandler as Parameters<ReturnType<typeof compose>>[0]);
