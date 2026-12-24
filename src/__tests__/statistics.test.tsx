import { render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import DomainStats from "@/app/(app)/stats/_components/DomainStats";
import { ProfileStatsGrid } from "@/app/(app)/profile/_components/ProfileStatsGrid";
import { DateTimeService } from "@/lib/domain/services/DateTimeService";
import { generateDynamicInsights } from "@/lib/domain/services/InsightService";
import {
  formatHoursMinutesFromSeconds,
  getTaskCompletionStats,
} from "@/lib/domain/services/StatsCalculationService";
import { StatsService } from "@/lib/domain/services/StatsService";
import { analyticsToCSVRows } from "@/lib/utils/csv-helpers";
import type { PomodoroSession, Task } from "@/types";

const DAY = 24 * 60 * 60 * 1000;

let nextId = 0;
const makeTask = (fields: Partial<Task> = {}): Task => ({
  id: String(nextId++),
  title: "Task",
  completed: false,
  status: "todo",
  createdAt: Date.now(),
  pomodoroCount: 0,
  tags: [],
  subTasks: [],
  ...fields,
});

const makeSession = (startedAt: string): PomodoroSession => ({
  id: startedAt,
  startedAt: Date.parse(startedAt),
  completedAt: Date.parse(startedAt) + 25 * 60 * 1000,
  duration: 1500,
  type: "work",
  completed: true,
});

const setNow = (now: string | Date) => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date(now));
};

afterEach(() => {
  vi.useRealTimers();
  localStorage.clear();
});

describe("Tasks tab of Statistics", () => {
  it("shows every counted task in a section", () => {
    const tasks = [
      makeTask(),
      makeTask({ status: "in-progress" }),
      makeTask({ dueDate: Date.now() + 5 * DAY }),
      makeTask({ dueDate: Date.now() - 5 * DAY }),
      makeTask({ completed: true, status: "done" }),
      makeTask({ status: "cancelled" }),
    ];
    const sections = StatsService.categorizeTasks(tasks);
    const shown = new Set([
      ...sections.completed,
      ...sections.inProgress,
      ...sections.upcoming,
      ...sections.failed,
      ...sections.overdue,
    ]);
    expect(shown.size).toBe(5);
    expect(StatsService.calculateTaskStats(tasks).totalVisible).toBe(5);
    expect(sections.upcoming).toContain(tasks[0]);
    expect(sections.upcoming).not.toContain(tasks[3]);
  });

  it("does not show a failed task as late or, once done, as failed", () => {
    const failed = makeTask({ failedAt: 1, dueDate: Date.now() - 5 * DAY });
    const doneAfterAll = makeTask({
      failedAt: 1,
      completed: true,
      status: "done",
    });
    const sections = StatsService.categorizeTasks([failed, doneAfterAll]);
    expect(sections.failed).toEqual([failed]);
    expect(sections.overdue).toEqual([]);
    expect(sections.completed).toEqual([doneAfterAll]);
  });
});

describe("Cancelled tasks", () => {
  const tasks = [
    makeTask({ completed: true, status: "done", subDomain: "education" }),
    makeTask({ status: "cancelled", subDomain: "education" }),
  ];

  it("count in no completion rate", () => {
    expect(getTaskCompletionStats(tasks)).toEqual({
      totalTasks: 1,
      completedTasks: 1,
      completionRate: 100,
      activeTasks: 0,
    });
    expect(StatsService.calculateTaskStats(tasks).completionRate).toBe(100);
  });

  it("count in no domain, on the page or in the CSV", () => {
    render(<DomainStats tasks={tasks} />);
    expect(screen.getByText("1/1 completed")).toBeInTheDocument();

    const rows = analyticsToCSVRows(
      {
        totalFocusTime: 0,
        totalSessions: 0,
        totalTasks: 1,
        completedTasks: 1,
        streak: 0,
      },
      [],
      tasks,
      () => "Career",
    );
    expect(rows).toContainEqual(["Completion Rate (%)", "100.00"]);
    expect(rows).toContainEqual(["Career", "1", "1", "100.00"]);
  });
});

describe("Focus time of the day", () => {
  it.each([
    // [time zone, now, first and last minute of that day]
    ["UTC", "2026-12-24T12:00Z", "2026-12-24T00:00Z", "2026-12-24T23:59Z"],
    ["Europe/Paris", "2026-12-24T12:00Z", "2026-12-23T23:00Z", "2026-12-24T22:59Z"],
    ["America/New_York", "2026-12-25T02:00Z", "2026-12-24T05:00Z", "2026-12-25T04:59Z"],
    ["Asia/Kolkata", "2026-12-24T12:00Z", "2026-12-23T18:30Z", "2026-12-24T18:29Z"],
    // The clocks change that day: it lasts 23, then 25 hours
    ["Europe/Paris", "2026-03-29T12:00Z", "2026-03-28T23:00Z", "2026-03-29T21:59Z"],
    ["America/New_York", "2026-11-01T18:00Z", "2026-11-01T04:00Z", "2026-11-02T04:59Z"],
  ])("follows the clock of %s (%s)", (timezone, now, first, last) => {
    localStorage.setItem("userTimezone", timezone);
    setNow(now);
    const minute = 60 * 1000;
    const before = new Date(Date.parse(first) - minute).toISOString();
    const after = new Date(Date.parse(last) + minute).toISOString();

    expect(DateTimeService.getStartOfDayInUserTimezone().getTime()).toBe(
      Date.parse(first),
    );
    const counted = StatsService.getTodaySessions(
      [before, first, last, after].map(makeSession),
    );
    expect(counted.map((session) => session.id)).toEqual([first, last]);
  });
});

describe("Insights", () => {
  const stats = {
    totalFocusTime: 1,
    totalTasks: 0,
    completedTasks: 0,
    totalSessions: 1,
    streak: 1,
  };
  const messages = (
    sessions: { started_at: string; duration: number }[],
    tasks: { id: string; status: string; sub_domain?: string }[] = [],
  ) =>
    generateDynamicInsights(stats, sessions, tasks).map(
      ({ message }) => message,
    );

  describe("on a Monday evening", () => {
    // Monday 21 December 2026; weeks start on Sunday
    beforeEach(() => setNow(new Date(2026, 11, 21, 20)));
    const session = (daysAgo: number, duration = 1500) => ({
      started_at: new Date(2026, 11, 21 - daysAgo, 10).toISOString(),
      duration,
    });

    it("sees no drop when the pace is the same", () => {
      const everyDay = Array.from({ length: 14 }, (_, day) => session(day));
      expect(messages(everyDay).join()).not.toMatch(/focus time/);
    });

    it("still sees a real drop", () => {
      expect(messages([session(0, 750), session(7)]).join()).toMatch(
        /decreased by 50.0%/,
      );
    });
  });

  it("names the neglected domain, and ignores tasks without one", () => {
    const tasks = [
      ...Array.from({ length: 20 }, (_, id) => ({
        id: `career-${id}`,
        status: "todo",
        sub_domain: "education",
      })),
      { id: "life", status: "todo", sub_domain: "health-fitness" },
      { id: "none", status: "todo" },
    ];
    expect(messages([], tasks)).toEqual([
      "Only 4.8% of your tasks are in Life Management & Social (Life)",
    ]);
  });
});

describe("Focus time on the profile", () => {
  it("keeps the minutes", () => {
    render(
      <ProfileStatsGrid
        totalSessions={1}
        completedTasks={0}
        totalFocusTime={formatHoursMinutesFromSeconds(1500)}
        currentStreak={1}
      />,
    );
    expect(screen.getByText("0h 25m")).toBeInTheDocument();
  });
});
