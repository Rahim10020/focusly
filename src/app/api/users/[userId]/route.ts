/**
 * @fileoverview User profile and statistics API route.
 *
 * Provides an endpoint to fetch a user's profile and statistics.
 * Supports privacy controls based on friendship status and visibility settings.
 * Works for both authenticated and unauthenticated users.
 *
 * Route: /api/users/[userId]
 */

import { z } from "zod";
import {
  compose,
  withErrorHandling,
  withLogging,
  withRateLimit,
  withOptionalAuth,
} from "@/lib/api/middleware";
import { successResponse, Errors } from "@/lib/api/utils/response";
import { getAdminSupabaseClient } from "@/lib/api/supabase";
import { logger } from "@/lib/logger";
import { Database } from "@/lib/supabase/database.types";
import type { AuthContext } from "@/lib/api/middleware/auth";

/**
 * User profile with statistics.
 */

// Validation schema for userId parameter
const UserIdSchema = z.string().uuid("Invalid user ID format");
type ProfileRow = Database["public"]["Tables"]["profiles"]["Row"];
type PublicProfile = Pick<ProfileRow, "id" | "username" | "avatar_url">;
type PublicStats = Omit<
  Database["public"]["Functions"]["compute_user_stats"]["Returns"][number],
  "user_id"
>;
/** A stat hidden by its owner is sent as null */
type VisibleStats = { [Field in keyof PublicStats]: PublicStats[Field] | null };

/**
 * Computes a user's stats from their sessions and tasks.
 */
async function getUserStats(userId: string): Promise<PublicStats | null> {
  const { data, error } = await getAdminSupabaseClient().rpc(
    "compute_user_stats",
    { p_user_id: userId },
  );
  if (error) throw error;
  if (!data?.[0]) return null;

  const { user_id: _userId, ...stats } = data[0];
  return stats;
}

/**
 * Derives a default username for a newly created profile.
 */
function deriveUsername(email?: string, userId?: string): string {
  if (email) {
    const local = email.split("@")[0]?.trim();
    if (local) return local;
  }
  return userId ? `user-${userId.slice(0, 8)}` : "user";
}

/**
 * Fetches a user's public or private profile based on authentication and friendship.
 */
async function getHandler(
  _request: any,
  context: unknown,
  _validatedData: unknown,
  auth: AuthContext | undefined,
) {
  const routeContext = context as { params: Promise<{ userId: string }> };
  const { userId } = await routeContext.params;

  // Validate userId format (UUID)
  const validationResult = UserIdSchema.safeParse(userId);
  if (!validationResult.success) {
    logger.warn("Invalid user ID format", {
      action: "userIdValidation",
      userId,
      errors: validationResult.error.format(),
    });
    return Errors.badRequest("Invalid user ID format");
  }

  const viewerId = auth?.userId;
  const supabase = getAdminSupabaseClient();

  // If viewing own profile, show all stats
  if (viewerId === userId) {
    let { data: profileData, error: profileError } = await supabase
      .from("profiles")
      .select("id, username, avatar_url")
      .eq("id", userId)
      .single();

    // Auto-create the profile if it is missing for the authenticated user.
    // The insert trigger then initializes the matching stats row.
    if ((profileError || !profileData) && auth?.userId) {
      const { data: created, error: createError } = await supabase
        .from("profiles")
        .insert({ id: userId, username: deriveUsername(auth.userEmail, userId) })
        .select("id, username, avatar_url")
        .single();

      if (createError || !created) {
        logger.error("Error creating user profile", createError as Error, {
          action: "createUserProfileOwn",
          userId,
        });
        return Errors.notFound("User not found");
      }

      profileData = created;
      profileError = null;
    }

    if (profileError || !profileData) {
      logger.error("Error fetching user profile", profileError as Error, {
        action: "getUserProfileOwn",
        userId,
      });
      return Errors.notFound("User not found");
    }

    const data: PublicProfile & {
      stats: PublicStats | null;
      isFriend: boolean;
    } = {
      ...profileData,
      stats: await getUserStats(userId),
      isFriend: true,
    };
    return successResponse(data);
  }

  // Check if viewer is a friend
  let isFriend = false;
  if (viewerId) {
    const { data: friendships } = await supabase
      .from("friends")
      .select("id")
      .or(
        `and(sender_id.eq.${viewerId},receiver_id.eq.${userId}),and(sender_id.eq.${userId},receiver_id.eq.${viewerId})`,
      )
      .eq("status", "accepted")
      .limit(1);
    isFriend = (friendships ?? []).length > 0;
  }

  // Get visibility settings
  const { data: visibilitySettings } = await supabase
    .from("stat_visibility")
    .select("stat_field, visible_to_friends")
    .eq("user_id", userId);

  const typedVisibilitySettings = (visibilitySettings ||
    []) as Database["public"]["Tables"]["stat_visibility"]["Row"][];

  const visibilityMap = new Map(
    typedVisibilitySettings.map((setting) => [
      setting.stat_field,
      setting.visible_to_friends,
    ]),
  );

  // Get profile and stats
  const { data: profileData, error: profileError } = await supabase
    .from("profiles")
    .select("id, username, avatar_url")
    .eq("id", userId)
    .single();

  if (profileError || !profileData) {
    logger.error("Error fetching user profile", profileError as Error, {
      action: "getUserProfile",
      userId,
      viewerId,
    });
    return Errors.notFound("User not found");
  }

  // Friends only, and without the stats that the owner chose to hide
  const stats = isFriend
    ? ((await getUserStats(userId)) as VisibleStats | null)
    : null;
  if (stats) {
    for (const field of Object.keys(stats) as (keyof VisibleStats)[]) {
      if (visibilityMap.get(field) === false) stats[field] = null;
    }
  }

  const userData: PublicProfile & {
    stats: VisibleStats | null;
    isFriend: boolean;
  } = { ...profileData, stats, isFriend };

  return successResponse(userData);
}

export const GET = compose(
  withErrorHandling(),
  withOptionalAuth(),
  withLogging(),
  withRateLimit("generous"),
)(getHandler);
