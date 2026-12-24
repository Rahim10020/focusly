/**
 * @fileoverview Centralized Statistics Business Logic Service
 * Consolidates all stats-related calculations and operations.
 *
 * Replaces logic from:
 * - useStats, useStatsAction, useStatsStorage, useStatsUtils
 * - StreakService
 * - stats-calculations.ts
 */

import { PomodoroSession, Stats, Task } from "@/types";
import { DateTimeService } from "./DateTimeService";
import { TIME_MS, TIME_SECONDS } from "@/constants";
import { addDays } from "date-fns";

/**
 * Streak information with current and longest streaks
 */
export interface StreakData {
  current: number;
  longest: number;
  lastActiveDate: Date | null;
}

/**
 * What challenges are measured on
 */
export interface AchievementStats {
  totalSessions: number;
  completedTasks: number;
  streak: number;
  todayFocusMinutes: number;
  todayCompletedTasks: number;
  monthSessions: number;
  /** Focus sessions finished before 9 AM */
  earlySessions: number;
  /** Focus sessions finished after 10 PM */
  lateSessions: number;
}

/**
 * Task categorization results
 */
export interface CategorizedTasks {
  active: Task[];
  inProgress: Task[];
  upcoming: Task[];
  completed: Task[];
  failed: Task[];
  overdue: Task[];
  postponed: Task[];
  cancelled: Task[];
}

/**
 * Unified task statistics
 */
export interface TaskStatsSummary {
  total: number;
  completed: number;
  failed: number;
  overdue: number;
  postponed: number;
  cancelled: number;
  completionRate: number;
  failureRate: number;
  totalVisible: number;
}

/**
 * Centralized Statistics Service
 * All stats and productivity calculations in one place
 */
export class StatsService {
  /**
   * Categorize tasks into different status groups
   */
  static categorizeTasks(tasks: Task[]): CategorizedTasks {
    const now = new Date();

    // inProgress: tasks explicitly marked as in-progress (and not completed/failed)
    const inProgress = tasks.filter(
      (t) => t.status === "in-progress" && !t.completed && !t.failedAt,
    );

    const overdue = tasks.filter(
      (t) =>
        (t.status === "todo" || t.status === "in-progress") &&
        !t.completed &&
        !t.failedAt &&
        !!t.dueDate &&
        DateTimeService.isDueDatePast(t.dueDate, now.getTime()),
    );

    // upcoming: everything still to do and not late, with or without a due
    // date, so that every counted task shows in a section
    const upcoming = tasks.filter(
      (t) =>
        !t.completed &&
        !t.failedAt &&
        t.status !== "cancelled" &&
        !overdue.includes(t),
    );

    return {
      active: tasks.filter(
        (t) => t.status === "todo" || t.status === "in-progress",
      ),
      inProgress,
      upcoming,
      completed: tasks.filter((t) => t.status === "done" || t.completed),
      failed: tasks.filter((t) => t.failedAt && !t.completed),
      overdue,
      postponed: tasks.filter((t) => t.status === "postponed"),
      cancelled: tasks.filter((t) => t.status === "cancelled"),
    };
  }

  /**
   * Calculate accurate task statistics
   */
  static calculateTaskStats(tasks: Task[]): TaskStatsSummary {
    const categorized = this.categorizeTasks(tasks);
    const totalVisible = tasks.length - (categorized.cancelled?.length || 0);

    return {
      total: tasks.length,
      completed: categorized.completed.length,
      failed: categorized.failed.length,
      overdue: categorized.overdue.length,
      postponed: categorized.postponed?.length || 0,
      cancelled: categorized.cancelled?.length || 0,
      completionRate:
        totalVisible > 0
          ? (categorized.completed.length / totalVisible) * 100
          : 0,
      failureRate:
        totalVisible > 0 ? (categorized.failed.length / totalVisible) * 100 : 0,
      totalVisible,
    };
  }

  /**
   * Get all sessions from today
   */
  static getTodaySessions(sessions: PomodoroSession[]): PomodoroSession[] {
    const todayStart = DateTimeService.getStartOfDayInUserTimezone();
    const todayEnd = DateTimeService.getEndOfDayInUserTimezone();
    const todayStart_ms = todayStart.getTime();
    const todayEnd_ms = todayEnd.getTime();

    return sessions.filter(
      (session) =>
        session.startedAt >= todayStart_ms &&
        session.startedAt <= todayEnd_ms &&
        session.completed,
    );
  }

  /**
   * Get total focus time for today in seconds
   */
  static getTodayFocusTime(sessions: PomodoroSession[]): number {
    return this.getTodaySessions(sessions)
      .filter((session) => session.type === "work")
      .reduce((total, session) => total + session.duration, 0);
  }

  /**
   * Calculate current and longest streaks from sessions
   */
  static calculateStreak(sessions: PomodoroSession[]): StreakData {
    if (!sessions.length) {
      return { current: 0, longest: 0, lastActiveDate: null };
    }

    // Group sessions by day (in user timezone)
    const sessionsByDay = new Map<string, PomodoroSession[]>();

    sessions.forEach((session) => {
      const dayKey = DateTimeService.formatDateInUserTimezone(
        new Date(session.startedAt),
      );

      if (!sessionsByDay.has(dayKey)) {
        sessionsByDay.set(dayKey, []);
      }
      sessionsByDay.get(dayKey)!.push(session);
    });

    // Sort dates in descending order
    const sortedDays = Array.from(sessionsByDay.keys()).sort().reverse();

    if (sortedDays.length === 0) {
      return { current: 0, longest: 0, lastActiveDate: null };
    }

    const today = DateTimeService.getTodayInUserTimezone();
    const yesterday = DateTimeService.formatDateInUserTimezone(
      addDays(new Date(), -1),
    );

    // No active streak if the latest activity is older than yesterday
    if (sortedDays[0] !== today && sortedDays[0] !== yesterday) {
      return {
        current: 0,
        longest: this.calculateLongestStreak(sortedDays),
        lastActiveDate: new Date(sortedDays[0]),
      };
    }

    // Calculate current streak from the latest active day
    let currentStreak = 0;
    let checkDate = sortedDays[0];
    let dayIndex = 0;

    while (dayIndex < sortedDays.length && sortedDays[dayIndex] === checkDate) {
      currentStreak++;
      dayIndex++;
      // Plain calendar day before, whatever the time zone
      checkDate = new Date(Date.parse(checkDate) - TIME_MS.DAY)
        .toISOString()
        .slice(0, 10);
    }

    return {
      current: currentStreak,
      longest: Math.max(currentStreak, this.calculateLongestStreak(sortedDays)),
      lastActiveDate: new Date(sortedDays[0]),
    };
  }

  /**
   * Find the longest consecutive streak in a sorted list of dates
   */
  private static calculateLongestStreak(sortedDays: string[]): number {
    let longest = 1;
    let current = 1;

    for (let i = 1; i < sortedDays.length; i++) {
      const currentDate = new Date(sortedDays[i - 1]);
      const previousDate = new Date(sortedDays[i]);
      const dayDiff = Math.floor(
        (currentDate.getTime() - previousDate.getTime()) /
          (1000 * 60 * 60 * 24),
      );

      if (dayDiff === 1) {
        current++;
        longest = Math.max(longest, current);
      } else {
        current = 1;
      }
    }

    return longest;
  }

  /**
   * Calculate total sessions completed today
   */
  static getTodaySessionCount(sessions: PomodoroSession[]): number {
    return this.getTodaySessions(sessions).length;
  }

  /**
   * Get total focus hours from all sessions
   */
  static getTotalFocusHours(sessions: PomodoroSession[]): number {
    const totalSeconds = sessions
      .filter((s) => s.completed && s.type === "work")
      .reduce((total, s) => total + s.duration, 0);
    return DateTimeService.secondsToHours(totalSeconds);
  }

  /**
   * Get average session duration in minutes
   */
  static getAverageSessionDuration(sessions: PomodoroSession[]): number {
    if (!sessions.length) return 0;
    const totalDuration = sessions.reduce((sum, s) => sum + s.duration, 0);
    return Math.round(totalDuration / sessions.length / TIME_SECONDS.MINUTE);
  }

  /**
   * Build the user's stats from their sessions and task counts.
   * Only finished focus sessions count: breaks and skipped sessions do not.
   */
  static calculateStats(
    sessions: PomodoroSession[],
    totalTasks: number,
    completedTasks: number,
  ): Stats {
    const focusSessions = sessions.filter(
      (s) => s.completed && s.type === "work",
    );
    const streak = this.calculateStreak(focusSessions);

    return {
      totalFocusTime: focusSessions.reduce((sum, s) => sum + s.duration, 0),
      totalSessions: focusSessions.length,
      totalTasks,
      completedTasks,
      streak: streak.current,
      longestStreak: streak.longest,
    };
  }

  /**
   * Build the figures used by the challenges
   */
  static getAchievementStats(
    sessions: PomodoroSession[],
    tasks: Task[],
  ): AchievementStats {
    const focusSessions = sessions.filter(
      (s) => s.completed && s.type === "work",
    );
    const endedAt = (s: PomodoroSession) =>
      s.completedAt ?? s.startedAt + DateTimeService.secondsToMs(s.duration);
    const completedTasks = tasks.filter(
      (t) => t.completed && t.status !== "cancelled",
    );
    const monthStart = DateTimeService.getStartOfMonth().getTime();

    return {
      totalSessions: focusSessions.length,
      completedTasks: completedTasks.length,
      streak: this.calculateStreak(focusSessions).current,
      todayFocusMinutes: Math.floor(
        this.getTodayFocusTime(focusSessions) / TIME_SECONDS.MINUTE,
      ),
      todayCompletedTasks: completedTasks.filter(
        (t) => t.completedAt && DateTimeService.isToday(t.completedAt),
      ).length,
      monthSessions: focusSessions.filter((s) => endedAt(s) >= monthStart)
        .length,
      earlySessions: focusSessions.filter(
        (s) => new Date(endedAt(s)).getHours() < 9,
      ).length,
      lateSessions: focusSessions.filter(
        (s) => new Date(endedAt(s)).getHours() >= 22,
      ).length,
    };
  }

  /**
   * Get productivity metrics for a date range
   */
  static getProductivityMetrics(
    sessions: PomodoroSession[],
    startDate: Date,
    endDate: Date,
  ) {
    const startMs = startDate.getTime();
    const endMs = endDate.getTime();

    const sessionsInRange = sessions.filter(
      (s) => s.startedAt >= startMs && s.startedAt <= endMs && s.completed,
    );

    return {
      sessionCount: sessionsInRange.length,
      totalFocusTime: sessionsInRange
        .filter((s) => s.type === "work")
        .reduce((total, s) => total + s.duration, 0),
      breakTime: sessionsInRange
        .filter((s) => s.type === "break")
        .reduce((total, s) => total + s.duration, 0),
    };
  }
}
