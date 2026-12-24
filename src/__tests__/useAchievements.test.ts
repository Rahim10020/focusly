import { act, renderHook, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { PomodoroSession, Task } from "@/types";

const mocks = vi.hoisted(() => ({
  rows: [] as { achievement_id: string; unlocked_at: string }[],
  upsert: vi.fn(async (..._args: unknown[]) => ({ error: null })),
  load: Promise.resolve(),
}));

vi.mock("@/hooks/useAuth", () => ({
  useSession: () => ({ data: { user: { id: "u1" } }, status: "authenticated" }),
}));
vi.mock("@/lib/supabase/client", () => ({
  getSupabaseClientOrNull: () => ({
    from: () => ({
      select: () => ({
        eq: async () => {
          await mocks.load;
          return { data: mocks.rows, error: null };
        },
      }),
      upsert: mocks.upsert,
    }),
  }),
}));

import { useAchievements } from "@/hooks/useAchievements";

const DAY = 24 * 60 * 60 * 1000;
const noon = new Date().setHours(12, 0, 0, 0);
const focus = (startedAt: number, id: string): PomodoroSession => ({
  id,
  type: "work",
  duration: 1500,
  completed: true,
  startedAt,
});
const doneTasks = (count: number) =>
  Array.from(
    { length: count },
    (_, i) =>
      ({ id: `t${i}`, title: "x", completed: true, completedAt: Date.now() }) as Task,
  );
const unlockedIds = (result: {
  current: ReturnType<typeof useAchievements>;
}) => result.current.unlockedAchievements.map(({ id }) => id);

describe("useAchievements", () => {
  beforeEach(() => {
    localStorage.clear();
    mocks.rows = [];
    mocks.load = Promise.resolve();
    mocks.upsert.mockClear();
  });

  it("unlocks streaks, the 20 tasks of the day and the 100 sessions of the month", async () => {
    const sessions = [
      ...[0, 1, 2].map((d) => focus(noon - d * DAY, `day${d}`)),
      ...Array.from({ length: 100 }, (_, i) => focus(Date.now(), `s${i}`)),
    ];
    const tasks = doneTasks(20);
    const { result } = renderHook(() => useAchievements({ sessions, tasks }));

    await waitFor(() =>
      expect(unlockedIds(result)).toEqual(
        expect.arrayContaining([
          "streak_3",
          "daily_tasks_20",
          "monthly_sessions_100",
        ]),
      ),
    );
    expect(mocks.upsert).toHaveBeenCalledWith(expect.anything(), {
      onConflict: "user_id,achievement_id",
      ignoreDuplicates: true,
    });
  });

  it("waits for the account before announcing, and never repeats an old one", async () => {
    let finishLoading = () => {};
    mocks.load = new Promise<void>((resolve) => (finishLoading = resolve));
    mocks.rows = [
      { achievement_id: "first_task", unlocked_at: "2026-01-02T00:00:00Z" },
    ];
    const tasks = doneTasks(1);
    const sessions: PomodoroSession[] = [];
    const { result } = renderHook(() => useAchievements({ sessions, tasks }));
    expect(result.current.announcedAchievement).toBeUndefined();

    await act(async () => finishLoading());

    await waitFor(() => expect(unlockedIds(result)).toEqual(["first_task"]));
    expect(result.current.announcedAchievement).toBeUndefined();
    expect(mocks.upsert).not.toHaveBeenCalled();
  });

  it("announces new achievements one at a time", async () => {
    const tasks = doneTasks(10);
    const sessions: PomodoroSession[] = [];
    const { result } = renderHook(() => useAchievements({ sessions, tasks }));

    await waitFor(() =>
      expect(result.current.announcedAchievement?.id).toBe("first_task"),
    );
    act(() => result.current.dismissAnnouncement());
    expect(result.current.announcedAchievement?.id).toBe("tasks_10");
    act(() => result.current.dismissAnnouncement());
    expect(result.current.announcedAchievement).toBeUndefined();
  });

  it("shows how far along the locked achievements are", async () => {
    const tasks = doneTasks(4);
    const sessions: PomodoroSession[] = [];
    const { result } = renderHook(() => useAchievements({ sessions, tasks }));
    await waitFor(() => expect(unlockedIds(result)).toEqual(["first_task"]));

    const next = result.current.lockedAchievements.find(
      ({ id }) => id === "tasks_10",
    );
    expect(next?.progress).toBe(4);
  });
});
