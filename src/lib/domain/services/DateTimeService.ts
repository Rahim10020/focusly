/**
 * @fileoverview Centralized Date & Time Business Logic Service
 * Consolidates all date/time calculations across the application with timezone awareness.
 *
 * This service replaces scattered logic in:
 * - src/lib/utils/date/* files
 * - StreakService
 * - useStatsUtils
 */

import { TIME_MS, TIME_SECONDS } from "@/constants";
import {
  addDays,
  startOfDay,
  endOfDay,
  startOfMonth,
  endOfMonth,
  startOfWeek,
  endOfWeek,
  differenceInDays,
  format,
} from "date-fns";

/**
 * Centralized Date & Time Service
 * Provides timezone-aware date calculations and utilities
 */
export class DateTimeService {
  /**
   * Get user's timezone from settings or browser
   */
  static getUserTimezone(): string {
    if (typeof window !== "undefined") {
      const savedTimezone = localStorage.getItem("userTimezone");
      if (savedTimezone) return savedTimezone;
    }
    return Intl.DateTimeFormat().resolvedOptions().timeZone;
  }

  /**
   * Format date as YYYY-MM-DD in user's timezone
   */
  static formatDateInUserTimezone(date: Date): string {
    const formatter = new Intl.DateTimeFormat("en-CA", {
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      timeZone: this.getUserTimezone(),
    });
    return formatter.format(date);
  }

  /**
   * Get today's date as YYYY-MM-DD string in user's timezone
   */
  static getTodayInUserTimezone(): string {
    return this.formatDateInUserTimezone(new Date());
  }

  /**
   * Get start of day in user's timezone as a Date object
   */
  static getStartOfDayInUserTimezone(date?: Date): Date {
    return this.getMidnightInUserTimezone(
      this.formatDateInUserTimezone(date || new Date()),
    );
  }

  /**
   * Moment when a "YYYY-MM-DD" day starts in the user's timezone
   */
  private static getMidnightInUserTimezone(day: string): Date {
    const utcMidnight = Date.parse(`${day}T00:00:00Z`);
    // Read twice: the clocks may change between the two midnights
    const guess = utcMidnight - this.getUserTimezoneOffset(utcMidnight);
    return new Date(utcMidnight - this.getUserTimezoneOffset(guess));
  }

  /**
   * How far the user's clock is ahead of UTC at a given moment, in milliseconds
   */
  private static getUserTimezoneOffset(timestamp: number): number {
    const parts = new Intl.DateTimeFormat("en-US", {
      timeZone: this.getUserTimezone(),
      hourCycle: "h23",
      year: "numeric",
      month: "numeric",
      day: "numeric",
      hour: "numeric",
      minute: "numeric",
      second: "numeric",
    }).formatToParts(new Date(timestamp));
    const read = (type: Intl.DateTimeFormatPartTypes) =>
      Number(parts.find((part) => part.type === type)?.value);
    const localTime = Date.UTC(
      read("year"),
      read("month") - 1,
      read("day"),
      read("hour"),
      read("minute"),
      read("second"),
    );
    return localTime - Math.floor(timestamp / TIME_MS.SECOND) * TIME_MS.SECOND;
  }

  /**
   * Get end of day in user's timezone
   */
  static getEndOfDayInUserTimezone(date?: Date): Date {
    const day = this.formatDateInUserTimezone(date || new Date());
    const nextDay = new Date(Date.parse(day) + TIME_MS.DAY)
      .toISOString()
      .slice(0, 10);
    return new Date(this.getMidnightInUserTimezone(nextDay).getTime() - 1);
  }

  /**
   * Check if a timestamp is today (in user's timezone)
   */
  static isToday(timestamp: number): boolean {
    const date = new Date(timestamp);
    return (
      this.formatDateInUserTimezone(date) === this.getTodayInUserTimezone()
    );
  }

  /**
   * Check if a timestamp is yesterday
   */
  static isYesterday(timestamp: number): boolean {
    const date = new Date(timestamp);
    const yesterday = addDays(new Date(), -1);
    return (
      this.formatDateInUserTimezone(date) ===
      this.formatDateInUserTimezone(yesterday)
    );
  }

  /**
   * Get start of current week
   */
  static getStartOfWeek(date?: Date): Date {
    return startOfWeek(date || new Date());
  }

  /**
   * Get end of current week
   */
  static getEndOfWeek(date?: Date): Date {
    return endOfWeek(date || new Date());
  }

  /**
   * Get start of current month
   */
  static getStartOfMonth(date?: Date): Date {
    return startOfMonth(date || new Date());
  }

  /**
   * Get end of current month
   */
  static getEndOfMonth(date?: Date): Date {
    return endOfMonth(date || new Date());
  }

  /**
   * Get number of days between two dates
   */
  static getDaysBetween(startDate: Date, endDate: Date): number {
    return Math.abs(differenceInDays(endDate, startDate));
  }

  /**
   * Add days to a date
   */
  static addDaysToDate(date: Date, days: number): Date {
    return addDays(date, days);
  }

  /**
   * Formatted duration from seconds (e.g., "2h 30m")
   */
  static formatDuration(totalSeconds: number): string {
    const hours = Math.floor(totalSeconds / TIME_SECONDS.HOUR);
    const minutes = Math.floor(
      (totalSeconds % TIME_SECONDS.HOUR) / TIME_SECONDS.MINUTE,
    );
    return `${hours}h ${minutes}m`;
  }

  /**
   * Convert seconds to hours
   */
  static secondsToHours(seconds: number): number {
    return Math.round(seconds / TIME_SECONDS.HOUR);
  }

  /**
   * Convert milliseconds to seconds
   */
  static msToSeconds(ms: number): number {
    return Math.floor(ms / TIME_MS.SECOND);
  }

  /**
   * Convert seconds to milliseconds
   */
  static secondsToMs(seconds: number): number {
    return seconds * TIME_MS.SECOND;
  }

  /**
   * Formats seconds into a MM:SS string format for timer display.
   */
  static formatTime(seconds: number): string {
    const minutes = Math.floor(seconds / 60);
    const remainingSeconds = seconds % 60;
    return `${String(minutes).padStart(2, "0")}:${String(remainingSeconds).padStart(2, "0")}`;
  }

  /**
   * Calculates the progress percentage of a timer.
   */
  static getProgress(timeLeft: number, totalTime: number): number {
    return ((totalTime - timeLeft) / totalTime) * 100;
  }

  /**
   * Checks if a timestamp represents tomorrow's date.
   */
  static isTomorrow(timestamp: number): boolean {
    const date = new Date(timestamp);
    const tomorrow = addDays(new Date(), 1);
    return (
      this.formatDateInUserTimezone(date) ===
      this.formatDateInUserTimezone(tomorrow)
    );
  }

  /**
   * Checks if a timestamp is in the past (before current time).
   */
  static isPast(timestamp: number): boolean {
    return timestamp < Date.now();
  }

  /**
   * Calculates the duration in minutes between two "HH:mm" formatted strings.
   */
  static calculateTimeDuration(start: string, end: string): string | null {
    if (!start || !end) return null;

    try {
      const startValue = start.includes(":") ? start : `${start}:00`;
      const endValue = end.includes(":") ? end : `${end}:00`;
      const [startHours, startMinutes = 0] = startValue.split(":").map(Number);
      const [endHours, endMinutes = 0] = endValue.split(":").map(Number);

      if (
        isNaN(startHours) ||
        isNaN(startMinutes) ||
        isNaN(endHours) ||
        isNaN(endMinutes)
      )
        return null;

      const startDateObj = new Date();
      startDateObj.setHours(startHours, startMinutes, 0, 0);
      const endDateObj = new Date();
      endDateObj.setHours(endHours, endMinutes, 0, 0);

      if (endDateObj <= startDateObj) {
        endDateObj.setDate(endDateObj.getDate() + 1);
      }

      const diffInMs = endDateObj.getTime() - startDateObj.getTime();
      const diffInMinutes = Math.round(diffInMs / (1000 * 60));

      if (diffInMinutes > 0) return diffInMinutes.toString();
      if (diffInMinutes < 0) return "";
      return null;
    } catch (error) {
      console.error("Error calculating duration:", error);
      return null;
    }
  }

  /**
   * Convert a "YYYY-MM-DD" form value to a timestamp in the user's local time.
   * `new Date("YYYY-MM-DD")` would read it as UTC and shift the day.
   */
  static parseDateInput(
    value: string | undefined | null,
    boundary: "start" | "end" = "start",
  ): number | undefined {
    if (!value) return undefined;
    const [year, month, day] = value.split("-").map(Number);
    if (!year || !month || !day) return undefined;
    const date = new Date(year, month - 1, day);
    return (boundary === "end" ? endOfDay(date) : date).getTime();
  }

  /**
   * Convert a timestamp to the "YYYY-MM-DD" value expected by date fields.
   */
  static toDateInput(timestamp: number | undefined | null): string {
    return timestamp ? format(new Date(timestamp), "yyyy-MM-dd") : "";
  }

  /**
   * Read a time as typed or stored ("9", "905", "14:05", "14:05:00") and
   * return it as "HH:mm", or null when it is not a time of the day.
   */
  static parseTimeInput(value: string | undefined | null): string | null {
    const match = /^(\d{1,2})(?::?(\d{2}))?(?::\d{2}(?:\.\d+)?)?$/.exec(
      value?.trim() ?? "",
    );
    if (!match) return null;
    const [, hours, minutes = "00"] = match;
    if (Number(hours) > 23 || Number(minutes) > 59) return null;
    return `${hours.padStart(2, "0")}:${minutes}`;
  }

  /**
   * A due date is a whole day: it is only past once that day is over.
   */
  static isDueDatePast(dueDate: number, now: number = Date.now()): boolean {
    return endOfDay(new Date(dueDate)).getTime() < now;
  }
}
