/**
 * @fileoverview Keeps the data stored on the device tied to a single account.
 */

import { STORAGE_KEYS } from "@/constants";
import { CacheService } from "@/lib/domain/services/CacheService";

const OWNER_KEY = "focusly_owner";

/** Settings and sound stay: they belong to the device, not to the account. */
const ACCOUNT_KEYS = [
  STORAGE_KEYS.TASKS,
  STORAGE_KEYS.ACTIVE_TASK,
  STORAGE_KEYS.TAGS,
  STORAGE_KEYS.SESSIONS,
  STORAGE_KEYS.POMODORO_STATE,
  STORAGE_KEYS.LAST_SESSION_END,
  STORAGE_KEYS.STATS,
  STORAGE_KEYS.ACHIEVEMENTS,
  STORAGE_KEYS.NOTIFIED_ACHIEVEMENTS,
  STORAGE_KEYS.SHOWN_REMINDERS,
];

/**
 * Removes every trace of the current account from the device.
 */
export function clearAccountStorage(): void {
  if (typeof window === "undefined") return;
  ACCOUNT_KEYS.forEach((key) => localStorage.removeItem(key));
  localStorage.removeItem(OWNER_KEY);
  void CacheService.clear();
}

/**
 * Must run before reading account data: when another account signs in on the
 * same device, what the previous one left is removed first.
 */
export function claimAccountStorage(userId: string): void {
  if (typeof window === "undefined") return;
  if (localStorage.getItem(OWNER_KEY) === userId) return;
  clearAccountStorage();
  localStorage.setItem(OWNER_KEY, userId);
}
