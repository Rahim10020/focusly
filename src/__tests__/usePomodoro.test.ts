import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { usePomodoro } from "@/hooks/usePomodoro";

const settings = {
  workDuration: 1500,
  shortBreakDuration: 300,
  longBreakDuration: 900,
  cyclesBeforeLongBreak: 4,
  autoStartBreaks: false,
  autoStartPomodoros: false,
};
const wait = (seconds: number) =>
  act(() => {
    vi.advanceTimersByTime(seconds * 1000);
  });

describe("usePomodoro", () => {
  beforeEach(() => {
    localStorage.clear();
    vi.useFakeTimers();
  });
  afterEach(() => vi.useRealTimers());

  it("keeps the right time when the page is left and opened again", () => {
    const first = renderHook(() => usePomodoro({ settings }));
    act(() => first.result.current.start());
    wait(300);
    expect(first.result.current.timeLeft).toBe(1200);
    first.unmount();

    vi.setSystemTime(Date.now() + 60 * 1000);
    const second = renderHook(() => usePomodoro({ settings }));

    expect(second.result.current.timeLeft).toBe(1140);
    expect(second.result.current.status).toBe("running");
  });

  it("records one finished session at the end of the time", () => {
    const onSessionComplete = vi.fn();
    const { result } = renderHook(() =>
      usePomodoro({ settings, onSessionComplete }),
    );
    act(() => result.current.start());
    wait(1501);

    expect(onSessionComplete).toHaveBeenCalledOnce();
    expect(onSessionComplete.mock.calls[0][0]).toMatchObject({
      type: "work",
      duration: 1500,
      completed: true,
    });
    expect(result.current.sessionType).toBe("break");
  });

  it("does not count a skipped session as finished", () => {
    const onSessionComplete = vi.fn();
    const { result } = renderHook(() =>
      usePomodoro({ settings, onSessionComplete }),
    );
    act(() => result.current.skip());

    const finished = onSessionComplete.mock.calls.filter(
      ([session]) => session.completed,
    );
    expect(finished).toHaveLength(0);
  });

  it("stays stopped after a reset, even with auto-start", () => {
    const { result } = renderHook(() =>
      usePomodoro({ settings: { ...settings, autoStartPomodoros: true } }),
    );
    act(() => result.current.skip());
    act(() => result.current.reset());
    wait(5);

    expect(result.current.status).toBe("idle");
  });
});
