/**
 * @fileoverview Achievements hook.
 * Loads the unlocked achievements of the account, measures the progress of the
 * others and unlocks those that reach their target.
 */

import { useCallback, useEffect, useMemo, useState } from 'react';
import { useSession } from '@/hooks/useAuth';
import { Achievement, PomodoroSession, Task } from '@/types';
import { retryWithBackoff } from '@/lib/utils/retry';
import { getSupabaseClientOrNull } from '@/lib/supabase/client';
import {
  StatsService,
  type AchievementStats,
} from '@/lib/domain/services/StatsService';
import { StorageService } from '@/lib/domain/services/StorageService';

/**
 * Achievement definition without runtime properties
 */
export type AchievementDefinition = Omit<Achievement, 'unlockedAt' | 'progress'>;

/**
 * Predefined achievement definitions with targets and metadata.
 */
export const ACHIEVEMENT_DEFINITIONS: AchievementDefinition[] = [
  // Beginner Level Achievements
  {
    id: 'first_task',
    title: 'Getting Started',
    description: 'Complete your first task',
    icon: '🎯',
    level: 'beginner',
    target: 1,
  },
  {
    id: 'first_pomodoro',
    title: 'First Focus',
    description: 'Complete your first pomodoro session',
    icon: '🍅',
    level: 'beginner',
    target: 1,
  },
  {
    id: 'pomodoro_10',
    title: 'Focused Warrior',
    description: 'Complete 10 pomodoro sessions',
    icon: '⚔️',
    level: 'beginner',
    target: 10,
  },
  {
    id: 'tasks_10',
    title: 'Task Crusher',
    description: 'Complete 10 tasks',
    icon: '💪',
    level: 'beginner',
    target: 10,
  },
  {
    id: 'streak_3',
    title: '3-Day Streak',
    description: 'Work 3 days in a row',
    icon: '🔥',
    level: 'beginner',
    target: 3,
  },
  {
    id: 'focus_time_60',
    title: 'Hour of Power',
    description: 'Focus for 60 minutes in a day',
    icon: '⏰',
    level: 'beginner',
    target: 60,
  },
  {
    id: 'early_bird',
    title: 'Early Bird',
    description: 'Complete a pomodoro before 9 AM',
    icon: '🌅',
    level: 'beginner',
    target: 1,
  },
  {
    id: 'night_owl',
    title: 'Night Owl',
    description: 'Complete a pomodoro after 10 PM',
    icon: '🦉',
    level: 'beginner',
    target: 1,
  },

  // Expert Level Achievements
  {
    id: 'pomodoro_50',
    title: 'Focus Master',
    description: 'Complete 50 pomodoro sessions',
    icon: '👑',
    level: 'expert',
    target: 50,
  },
  {
    id: 'pomodoro_100',
    title: 'Centurion',
    description: 'Complete 100 pomodoro sessions',
    icon: '🏆',
    level: 'expert',
    target: 100,
  },
  {
    id: 'pomodoro_500',
    title: 'Focus Legend',
    description: 'Complete 500 pomodoro sessions',
    icon: '🌟',
    level: 'expert',
    target: 500,
  },
  {
    id: 'tasks_50',
    title: 'Productivity Pro',
    description: 'Complete 50 tasks',
    icon: '💼',
    level: 'expert',
    target: 50,
  },
  {
    id: 'tasks_200',
    title: 'Task Master',
    description: 'Complete 200 tasks',
    icon: '🎖️',
    level: 'expert',
    target: 200,
  },
  {
    id: 'streak_7',
    title: 'Week Warrior',
    description: 'Work 7 days in a row',
    icon: '⚡',
    level: 'expert',
    target: 7,
  },
  {
    id: 'streak_30',
    title: 'Monthly Master',
    description: 'Work 30 days in a row',
    icon: '💎',
    level: 'expert',
    target: 30,
  },
  {
    id: 'streak_100',
    title: 'Century Streak',
    description: 'Work 100 days in a row',
    icon: '🔥',
    level: 'expert',
    target: 100,
  },
  {
    id: 'focus_time_240',
    title: 'Deep Work Champion',
    description: 'Focus for 4 hours in a day',
    icon: '🧠',
    level: 'expert',
    target: 240,
  },
  {
    id: 'focus_time_480',
    title: 'Ultra Focus',
    description: 'Focus for 8 hours in a day',
    icon: '🎯',
    level: 'expert',
    target: 480,
  },
  {
    id: 'daily_tasks_20',
    title: 'Daily Dynamo',
    description: 'Complete 20 tasks in a single day',
    icon: '⚡',
    level: 'expert',
    target: 20,
  },
  {
    id: 'monthly_sessions_100',
    title: 'Monthly Momentum',
    description: 'Complete 100 pomodoro sessions in one month',
    icon: '📅',
    level: 'expert',
    target: 100,
  },
];

/**
 * Current progress of an achievement, to compare with its target
 */
function getProgress(achievementId: string, stats: AchievementStats): number {
  switch (achievementId) {
    case 'first_task':
    case 'tasks_10':
    case 'tasks_50':
    case 'tasks_200':
      return stats.completedTasks;
    case 'first_pomodoro':
    case 'pomodoro_10':
    case 'pomodoro_50':
    case 'pomodoro_100':
    case 'pomodoro_500':
      return stats.totalSessions;
    case 'streak_3':
    case 'streak_7':
    case 'streak_30':
    case 'streak_100':
      return stats.streak;
    case 'focus_time_60':
    case 'focus_time_240':
    case 'focus_time_480':
      return stats.todayFocusMinutes;
    case 'daily_tasks_20':
      return stats.todayCompletedTasks;
    case 'monthly_sessions_100':
      return stats.monthSessions;
    case 'early_bird':
      return stats.earlySessions;
    case 'night_owl':
      return stats.lateSessions;
    default:
      return 0;
  }
}

/** Unlock date of each unlocked achievement */
type UnlockedAchievements = Record<string, number>;

interface UseAchievementsProps {
  sessions: PomodoroSession[];
  tasks: Task[];
}

export interface UseAchievementsReturn {
  achievements: Achievement[];
  unlockedAchievements: Achievement[];
  lockedAchievements: Achievement[];
  /** Achievement to announce now: they come one at a time */
  announcedAchievement: Achievement | undefined;
  dismissAnnouncement: () => void;
}

/**
 * Unified achievements hook.
 * Nothing is unlocked or announced before the account's own achievements are
 * loaded, so that one already won never shows up again.
 */
export function useAchievements({
  sessions,
  tasks,
}: UseAchievementsProps): UseAchievementsReturn {
  const { data: session } = useSession();
  const userId = session?.user?.id;

  // null until the account's achievements are loaded
  const [unlocked, setUnlocked] = useState<UnlockedAchievements | null>(null);
  const [announcements, setAnnouncements] = useState<string[]>([]);

  const stats = useMemo(
    () => StatsService.getAchievementStats(sessions, tasks),
    [sessions, tasks],
  );

  useEffect(() => {
    setUnlocked(null);
    const supabaseClient = getSupabaseClientOrNull();
    if (!userId || !supabaseClient) return;

    let isCurrent = true;
    const loadUnlocked = async () => {
      try {
        const { data, error } = await retryWithBackoff(async () =>
          supabaseClient
            .from('achievements')
            .select('achievement_id, unlocked_at')
            .eq('user_id', userId),
        );
        if (error) throw error;
        if (!isCurrent) return;
        setUnlocked(
          Object.fromEntries(
            (data ?? []).map((row) => [
              row.achievement_id,
              new Date(row.unlocked_at ?? Date.now()).getTime(),
            ]),
          ),
        );
      } catch (error) {
        console.error('Error loading achievements:', error);
      }
    };
    void loadUnlocked();

    return () => {
      isCurrent = false;
    };
  }, [userId]);

  const saveUnlocked = useCallback(
    async (achievementIds: string[]) => {
      const supabaseClient = getSupabaseClientOrNull();
      if (!userId || !supabaseClient) return;

      const unlockedAt = new Date().toISOString();
      try {
        const { error } = await retryWithBackoff(async () =>
          supabaseClient.from('achievements').upsert(
            achievementIds.map((achievementId) => ({
              user_id: userId,
              achievement_id: achievementId,
              unlocked_at: unlockedAt,
            })),
            // Keep the date of an achievement won on another device
            { onConflict: 'user_id,achievement_id', ignoreDuplicates: true },
          ),
        );
        if (error) throw error;
      } catch (error) {
        // Still reached at the next visit, so it will be saved then
        console.error('Error saving achievements:', error);
      }
    },
    [userId],
  );

  useEffect(() => {
    if (!unlocked) return;

    const reached = ACHIEVEMENT_DEFINITIONS.filter(
      ({ id, target }) =>
        !unlocked[id] && getProgress(id, stats) >= (target ?? 1),
    ).map(({ id }) => id);
    if (reached.length === 0) return;

    const now = Date.now();
    setUnlocked((prev) => ({
      ...Object.fromEntries(reached.map((id) => [id, now])),
      ...prev,
    }));
    void saveUnlocked(reached);

    const announced =
      StorageService.getLocal<string[]>('NOTIFIED_ACHIEVEMENTS') ?? [];
    const toAnnounce = reached.filter((id) => !announced.includes(id));
    if (toAnnounce.length > 0) {
      StorageService.setLocal('NOTIFIED_ACHIEVEMENTS', [
        ...announced,
        ...toAnnounce,
      ]);
      setAnnouncements((prev) => [...prev, ...toAnnounce]);
    }
  }, [unlocked, stats, saveUnlocked]);

  const achievements = useMemo<Achievement[]>(
    () =>
      ACHIEVEMENT_DEFINITIONS.map((definition) => {
        const unlockedAt = unlocked?.[definition.id];
        return {
          ...definition,
          unlockedAt,
          progress: unlockedAt
            ? definition.target
            : getProgress(definition.id, stats),
        };
      }),
    [unlocked, stats],
  );

  const dismissAnnouncement = useCallback(
    () => setAnnouncements((prev) => prev.slice(1)),
    [],
  );

  return {
    achievements,
    unlockedAchievements: achievements.filter((a) => a.unlockedAt),
    lockedAchievements: achievements.filter((a) => !a.unlockedAt),
    announcedAchievement: achievements.find((a) => a.id === announcements[0]),
    dismissAnnouncement,
  };
}
