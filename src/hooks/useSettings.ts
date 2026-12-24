/**
 * @fileoverview User settings management hook.
 * Manages timer settings including work duration, break durations,
 * cycle configuration, and auto-start preferences with localStorage persistence.
 */

import { useMemo } from "react";
import { useLocalStorage } from "./useLocalStorage";
import { STORAGE_KEYS, TIMER_DEFAULTS, TIMER_LIMITS } from "@/constants";

/**
 * Timer configuration settings interface.
 * @interface TimerSettings
 */
export interface TimerSettings {
  /** Work session duration in seconds */
  workDuration: number;
  /** Short break duration in seconds */
  shortBreakDuration: number;
  /** Long break duration in seconds */
  longBreakDuration: number;
  /** Number of work cycles before a long break */
  cyclesBeforeLongBreak: number;
  /** Whether to automatically start breaks after work sessions */
  autoStartBreaks: boolean;
  /** Whether to automatically start work sessions after breaks */
  autoStartPomodoros: boolean;
}

/**
 * Default timer settings following standard Pomodoro technique.
 * @constant
 */
const DEFAULT_SETTINGS: TimerSettings = {
  ...TIMER_DEFAULTS,
};

/**
 * Replaces missing or unusable values: a duration of 0 would end sessions in a
 * loop, and 0 cycles would never reach a long break.
 */
export function sanitizeTimerSettings(
  settings: Partial<TimerSettings> | null | undefined,
): TimerSettings {
  const merged = { ...DEFAULT_SETTINGS, ...(settings ?? {}) };
  const keep = (key: keyof typeof TIMER_LIMITS) => {
    const value = Number(merged[key]);
    if (!Number.isFinite(value)) return DEFAULT_SETTINGS[key];
    const { min, max } = TIMER_LIMITS[key];
    return Math.min(max, Math.max(min, Math.round(value)));
  };

  return {
    ...merged,
    workDuration: keep("workDuration"),
    shortBreakDuration: keep("shortBreakDuration"),
    longBreakDuration: keep("longBreakDuration"),
    cyclesBeforeLongBreak: keep("cyclesBeforeLongBreak"),
  };
}

/**
 * Hook for managing user timer settings.
 * Persists settings to localStorage and provides update/reset functionality.
 *
 * @returns {Object} Settings state and management functions
 * @returns {TimerSettings} returns.settings - Current timer settings
 * @returns {Function} returns.updateSettings - Update one or more settings
 * @returns {Function} returns.resetSettings - Reset all settings to defaults
 * @returns {TimerSettings} returns.defaultSettings - Default settings reference
 *
 * @example
 * const { settings, updateSettings, resetSettings } = useSettings();
 *
 * // Update work duration to 30 minutes
 * updateSettings({ workDuration: 30 * 60 });
 *
 * // Enable auto-start for breaks
 * updateSettings({ autoStartBreaks: true });
 *
 * // Reset all settings to defaults
 * resetSettings();
 */
export function useSettings() {
  const [storedSettings, setSettings] = useLocalStorage<TimerSettings>(
    STORAGE_KEYS.SETTINGS,
    DEFAULT_SETTINGS,
  );

  const settings = useMemo(
    () => sanitizeTimerSettings(storedSettings),
    [storedSettings],
  );

  const updateSettings = (updates: Partial<TimerSettings>) => {
    setSettings((prev) => sanitizeTimerSettings({ ...prev, ...updates }));
  };

  const resetSettings = () => {
    setSettings(DEFAULT_SETTINGS);
  };

  return {
    settings,
    updateSettings,
    resetSettings,
    defaultSettings: DEFAULT_SETTINGS,
  };
}
