/**
 * @fileoverview Refactored Statistics Hook
 * Consolidates useStats, useStatsStorage, and useStatsActions into a single hook.
 * Uses domain services for all business logic calculations.
 */

import { useState, useEffect, useCallback, useMemo, useRef } from "react";
import { useSession } from "@/hooks/useAuth";
import { Stats, PomodoroSession, Task } from "@/types";
import { StorageService } from "@/lib/domain/services/StorageService";
import { StatsService, StreakData } from "@/lib/domain/services/StatsService";
import { getTaskCompletionStats } from "@/lib/domain/services/StatsCalculationService";
import { getSupabaseClientOrNull } from "@/lib/supabase/client";
import {
  mapSessionToDbInsert,
  mapDbSessionToSession,
} from "@/lib/supabase/mappers";
import { claimAccountStorage } from "@/lib/utils/accountStorage";
import { PendingWrites } from "@/lib/utils/pendingWrites";
import { retryWithBackoff } from "@/lib/utils/retry";
import { useAppToast } from "./useAppToast";

const SESSIONS_PAGE_SIZE = 1000;
const NO_TASKS: Task[] = [];
/** The task of the session is gone, deleted here or on another device */
const FOREIGN_KEY_VIOLATION = "23503";

interface UseStatsReturn {
  // State
  stats: Stats;
  sessions: PomodoroSession[];
  loading: boolean;
  error: string | null;

  // Actions
  addSession: (session: PomodoroSession) => Promise<void>;
  refreshStats: () => Promise<void>;

  // Computed values (memoized)
  todaySessions: PomodoroSession[];
  todayFocusTime: number;
  streak: StreakData;
  averageSessionDuration: number;

  // Backward compatibility methods
  getTodaySessions: () => PomodoroSession[];
  getTodayFocusTime: () => number;
}

/**
 * Unified Stats Hook
 * Manages all statistics with localStorage fallback and Supabase sync
 *
 * @param tasks - Tasks to count in the totals, when the page shows them
 */
export function useStats(tasks: Task[] = NO_TASKS): UseStatsReturn {
  const { data: session } = useSession();
  const { actionError } = useAppToast();

  // State
  const [sessions, setSessions] = useState<PomodoroSession[]>(
    () => StorageService.getLocal("SESSIONS") || [],
  );

  const [loading, setLoading] = useState(!session); // Only loading if not authenticated
  const [error, setError] = useState<string | null>(null);
  // A slow answer must not replace the one of a newer request
  const latestSyncRef = useRef(0);
  const [pendingWrites] = useState(() => new PendingWrites());

  // Totals and streak always come from the sessions themselves, so they are
  // the same on every device.
  const stats = useMemo<Stats>(() => {
    const { totalTasks, completedTasks } = getTaskCompletionStats(tasks);
    return StatsService.calculateStats(sessions, totalTasks, completedTasks);
  }, [sessions, tasks]);

  /**
   * Sync data from Supabase (for authenticated users)
   */
  const syncFromSupabase = useCallback(async () => {
    if (!session?.user?.id) return;
    const supabaseClient = getSupabaseClientOrNull();
    if (!supabaseClient) return;

    const sync = ++latestSyncRef.current;
    const isLatest = () => sync === latestSyncRef.current;
    setLoading(true);
    setError(null);

    const readRows = async () => {
      const rows: Record<string, any>[] = [];
      // Supabase caps every answer at 1000 rows: read page by page
      for (let from = 0; ; from += SESSIONS_PAGE_SIZE) {
        const { data, error: sessionsError } = await retryWithBackoff(
          async () => {
            return supabaseClient
              .from("sessions")
              .select("*")
              .eq("user_id", session.user.id)
              .order("created_at", { ascending: false })
              .order("id")
              .range(from, from + SESSIONS_PAGE_SIZE - 1);
          },
        );
        if (sessionsError) throw sessionsError;
        rows.push(...(data || []));
        if (!data || data.length < SESSIONS_PAGE_SIZE) return rows;
      }
    };

    try {
      const rows = await pendingWrites.read(readRows);
      if (isLatest()) setSessions(rows.map((s) => mapDbSessionToSession(s)));
    } catch (err) {
      console.error("Failed to sync stats from Supabase:", err);
      if (isLatest()) setError("Failed to sync statistics");
    } finally {
      if (isLatest()) setLoading(false);
    }
  }, [session?.user?.id, pendingWrites]);

  // Load the account's sessions: device copy first, then the database
  useEffect(() => {
    if (session?.user?.id) claimAccountStorage(session.user.id);
    setSessions(StorageService.getLocal<PomodoroSession[]>("SESSIONS") || []);
    void syncFromSupabase();
  }, [session?.user?.id, syncFromSupabase]);

  useEffect(() => {
    StorageService.setLocal("SESSIONS", sessions);
  }, [sessions]);

  /**
   * Add a new session
   */
  const addSession = useCallback(
    async (newSession: PomodoroSession) => {
      // Update local state immediately
      setSessions((prev) => [...prev, newSession]);

      // Sync to Supabase if authenticated
      if (session?.user?.id) {
        try {
          const supabaseClient = getSupabaseClientOrNull();
          if (!supabaseClient) return;
          const dbData = mapSessionToDbInsert(newSession, session.user.id);
          const save = (row: ReturnType<typeof mapSessionToDbInsert>) =>
            pendingWrites.track(
              retryWithBackoff(async () =>
                supabaseClient.from("sessions").insert(row as any),
              ),
            );
          let { error: insertError } = await save(dbData);
          if (insertError?.code === FOREIGN_KEY_VIOLATION) {
            // The time was spent all the same: keep it without its task
            ({ error: insertError } = await save({ ...dbData, task_id: null }));
          }
          if (insertError) throw insertError;
        } catch (err) {
          console.error("Failed to save session to Supabase:", err);
          actionError("Failed to save session");
        }
      }
    },
    [session?.user?.id, actionError, pendingWrites],
  );

  /**
   * Refresh stats from Supabase
   */
  const refreshStats = useCallback(async () => {
    await syncFromSupabase();
  }, [syncFromSupabase]);

  // Memoized computed values using services
  const todaySessions = useMemo(
    () => StatsService.getTodaySessions(sessions),
    [sessions],
  );

  const todayFocusTime = useMemo(
    () => StatsService.getTodayFocusTime(sessions),
    [sessions],
  );

  const streak = useMemo(
    () => StatsService.calculateStreak(sessions),
    [sessions],
  );

  const averageSessionDuration = useMemo(
    () => StatsService.getAverageSessionDuration(sessions),
    [sessions],
  );

  /**
   * Getter function for today's sessions (for backward compatibility)
   */
  const getTodaySessions = useCallback(() => todaySessions, [todaySessions]);

  /**
   * Getter function for today's focus time (for backward compatibility)
   */
  const getTodayFocusTime = useCallback(() => todayFocusTime, [todayFocusTime]);

  return {
    stats,
    sessions,
    loading,
    error,
    addSession,
    refreshStats,
    todaySessions,
    todayFocusTime,
    streak,
    averageSessionDuration,
    getTodaySessions,
    getTodayFocusTime,
  };
}
