import { describe, expect, it } from "vitest";
import { sanitizeTimerSettings } from "@/hooks/useSettings";

describe("sanitizeTimerSettings", () => {
  it("replaces a duration of 0, which would end sessions in a loop", () => {
    const settings = sanitizeTimerSettings({
      workDuration: 0,
      shortBreakDuration: NaN,
      cyclesBeforeLongBreak: 0,
    });

    expect(settings.workDuration).toBe(60);
    expect(settings.shortBreakDuration).toBe(300);
    expect(settings.cyclesBeforeLongBreak).toBe(2);
  });

  it("keeps valid settings as they are", () => {
    const custom = {
      workDuration: 5400,
      shortBreakDuration: 1200,
      longBreakDuration: 3600,
      cyclesBeforeLongBreak: 2,
      autoStartBreaks: true,
      autoStartPomodoros: false,
    };

    expect(sanitizeTimerSettings(custom)).toEqual(custom);
  });
});
