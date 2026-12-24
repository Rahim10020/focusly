import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Task } from "@/types";

const settings = vi.hoisted(() => ({
  workDuration: 60,
  shortBreakDuration: 300,
  longBreakDuration: 900,
  cyclesBeforeLongBreak: 4,
  autoStartBreaks: false,
  autoStartPomodoros: false,
}));
vi.mock("@/hooks/useSettings", () => ({ useSettings: () => ({ settings }) }));
vi.mock("@/hooks/useSound", () => ({
  useSound: () => ({
    playWorkStart: vi.fn(),
    playWorkPause: vi.fn(),
    playWorkComplete: vi.fn(),
    playBreakComplete: vi.fn(),
  }),
}));
vi.mock("@/components/providers/NotificationsProvider", () => ({
  useNotificationsContext: () => ({
    permission: "granted",
    requestPermission: vi.fn(),
  }),
}));

const data = vi.hoisted(() => ({
  tasks: [] as Task[],
  loading: false,
  addSession: vi.fn(),
  incrementPomodoro: vi.fn(),
}));
vi.mock("@/components/providers/AppDataProvider", () => ({
  useTasksContext: () => ({
    tasks: data.tasks,
    activeTaskId: "t1",
    loading: data.loading,
    setActiveTask: vi.fn(),
    incrementPomodoro: data.incrementPomodoro,
  }),
  useStatsContext: () => ({ addSession: data.addSession, loading: false }),
}));

import { PomodoroProvider } from "@/app/(app)/home/_components/pomodoro/PomodoroProvider";
import PomodoroTimer from "@/app/(app)/home/_components/pomodoro/PomodoroTimer";

const task: Task = {
  id: "t1",
  title: "Write the report",
  completed: false,
  status: "todo",
  createdAt: 0,
  pomodoroCount: 0,
};
const systemNotification = vi.fn();
let hasFocus = true;

const finishSession = (seconds: number) =>
  act(() => {
    vi.advanceTimersByTime(seconds * 1000 + 100);
  });

const onHome = (
  <PomodoroProvider>
    <PomodoroTimer />
  </PomodoroProvider>
);
const onCalendar = (
  <PomodoroProvider>
    <p>Calendar</p>
  </PomodoroProvider>
);

const startTimer = () => {
  const view = render(onHome);
  fireEvent.click(screen.getByRole("button", { name: "Start" }));
  return view;
};

describe("End of a session", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.clearAllMocks();
    localStorage.clear();
    settings.autoStartBreaks = false;
    data.tasks = [task];
    data.loading = false;
    hasFocus = true;
    vi.spyOn(document, "hasFocus").mockImplementation(() => hasFocus);
    vi.stubGlobal(
      "Notification",
      Object.assign(
        function (title: string, options: NotificationOptions) {
          systemNotification(title, options);
          return { close: vi.fn() };
        },
        { permission: "granted" },
      ),
    );
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("shows the card, and no system notification, in front of the app", () => {
    startTimer();
    finishSession(60);
    expect(screen.getByText("Time for a break")).toBeInTheDocument();
    expect(
      screen.getByText("1 min of focus on “Write the report”"),
    ).toBeInTheDocument();
    expect(systemNotification).not.toHaveBeenCalled();
    expect(data.addSession).toHaveBeenCalledTimes(1);
    expect(data.incrementPomodoro).toHaveBeenCalledWith("t1");
  });

  it("also goes through the system, with the logo, when away", () => {
    startTimer();
    hasFocus = false;
    finishSession(60);
    expect(systemNotification).toHaveBeenCalledWith("Time for a break", {
      icon: "/icon-192.png",
      body: "1 min of focus on “Write the report”",
      tag: "pomodoro-session",
    });
    // Still there when the user comes back
    finishSession(60);
    expect(screen.getByText("Time for a break")).toBeInTheDocument();
  });

  it("starts the break, then announces its end", () => {
    startTimer();
    finishSession(60);
    fireEvent.click(screen.getByRole("button", { name: "Start 5 min break" }));
    expect(screen.queryByText("Time for a break")).toBeNull();
    expect(screen.getByRole("button", { name: "Pause" })).toBeInTheDocument();

    finishSession(300);
    expect(screen.getByText("Ready to focus again?")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Start focus" }));
    expect(screen.getByRole("button", { name: "Pause" })).toBeInTheDocument();
  });

  it("closes with Later, or when the timer is started below", () => {
    startTimer();
    finishSession(60);
    fireEvent.click(screen.getByRole("button", { name: "Later" }));
    expect(screen.queryByRole("status")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Start" }));
    finishSession(300);
    fireEvent.click(screen.getByRole("button", { name: "Start" }));
    expect(screen.queryByText("Ready to focus again?")).toBeNull();
  });

  it("asks nothing and leaves when the break starts by itself", () => {
    settings.autoStartBreaks = true;
    startTimer();
    finishSession(60);
    expect(screen.getByText("Time for a break")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Later" })).toBeNull();
    finishSession(10);
    expect(screen.queryByText("Time for a break")).toBeNull();
  });

  it("goes away when the break is skipped", () => {
    startTimer();
    finishSession(60);
    fireEvent.keyDown(document.body, { key: "s" });
    expect(screen.queryByText("Time for a break")).toBeNull();
  });

  it("records and announces the end on another page than Home", () => {
    const { rerender } = startTimer();
    rerender(onCalendar);
    finishSession(60);
    expect(data.addSession).toHaveBeenCalledTimes(1);
    expect(screen.getByText("Time for a break")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Start 5 min break" }));

    rerender(onHome);
    expect(screen.getByRole("button", { name: "Pause" })).toBeInTheDocument();
  });

  it("waits for the account's data before it records a session", () => {
    const { rerender } = startTimer();
    data.loading = true;
    rerender(onHome);
    finishSession(60);
    expect(data.addSession).not.toHaveBeenCalled();

    data.loading = false;
    rerender(<div key="other">{onHome}</div>);
    finishSession(1);
    expect(data.addSession).toHaveBeenCalledTimes(1);
  });

  it("follows the keyboard, except while the user types", () => {
    startTimer();
    fireEvent.keyDown(document.body, { key: " " });
    expect(screen.getByRole("button", { name: /resume|start/i })).toBeVisible();

    const field = document.body.appendChild(document.createElement("input"));
    fireEvent.keyDown(field, { key: " " });
    expect(screen.queryByRole("button", { name: "Pause" })).toBeNull();
    field.remove();
  });
});
