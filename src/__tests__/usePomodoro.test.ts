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

  it("still records a session that ended more than a day ago", () => {
    const first = renderHook(() => usePomodoro({ settings }));
    act(() => first.result.current.start());
    first.unmount();
    const endsAt = Date.now() + 1500 * 1000;

    vi.setSystemTime(Date.now() + 3 * 24 * 3600 * 1000);
    const onSessionComplete = vi.fn();
    renderHook(() => usePomodoro({ settings, onSessionComplete }));

    expect(onSessionComplete).toHaveBeenCalledOnce();
    expect(onSessionComplete.mock.calls[0][0].completedAt).toBe(endsAt);
  });

  describe("with two tabs open", () => {
    const STATE = "focusly_pomodoro_state";
    /** The browser tells the other tabs only; here both share one window */
    const tellOtherTabs = () =>
      act(() => {
        window.dispatchEvent(new StorageEvent("storage", { key: STATE }));
      });

    it("records the session once", () => {
      const onSessionComplete = vi.fn();
      const options = { settings, onSessionComplete };
      const first = renderHook(() => usePomodoro(options));
      act(() => first.result.current.start());
      renderHook(() => usePomodoro(options));
      wait(1501);

      expect(onSessionComplete).toHaveBeenCalledOnce();
    });

    it("follows a pause, without sending it back", () => {
      const first = renderHook(() => usePomodoro({ settings }));
      act(() => first.result.current.start());
      const second = renderHook(() => usePomodoro({ settings }));
      wait(300);
      act(() => first.result.current.pause());
      const saved = localStorage.getItem(STATE);
      vi.setSystemTime(Date.now() + 500);
      tellOtherTabs();

      expect(second.result.current.status).toBe("paused");
      expect(second.result.current.timeLeft).toBe(1200);
      expect(localStorage.getItem(STATE)).toBe(saved);
    });

    it("records nothing for a session that the other tab has dropped", () => {
      const onSessionComplete = vi.fn();
      const first = renderHook(() => usePomodoro({ settings }));
      act(() => first.result.current.start());
      // Asleep: it does not hear about the reset
      const asleep = renderHook(() =>
        usePomodoro({ settings, onSessionComplete }),
      );
      act(() => first.result.current.reset());
      wait(1501);

      expect(onSessionComplete).not.toHaveBeenCalled();
      expect(asleep.result.current.status).toBe("idle");
    });
  });
});
