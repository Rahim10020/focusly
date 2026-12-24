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
    permission: "denied",
    requestPermission: vi.fn(),
  }),
}));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn() }) }));

const addSession = vi.fn();
const data = vi.hoisted(() => ({
  tasks: [] as Task[],
  activeTaskId: null as string | null,
}));
vi.mock("@/components/providers/AppDataProvider", async () => {
  const { useState } = await import("react");
  return {
    useTasksContext: () => {
      const [activeTaskId, setActiveTask] = useState(data.activeTaskId);
      return {
        tasks: data.tasks,
        activeTaskId,
        loading: false,
        setActiveTask,
        incrementPomodoro: vi.fn(),
      };
    },
    useStatsContext: () => ({ addSession, loading: false }),
  };
});

import PomodoroBar from "@/app/(app)/home/_components/pomodoro/PomodoroBar";
import {
  PomodoroProvider,
  useStartOnTask,
} from "@/app/(app)/home/_components/pomodoro/PomodoroProvider";
import TaskList from "@/app/(app)/tasks/_components/board/TaskList";

const makeTask = (id: string, fields: Partial<Task> = {}): Task => ({
  id,
  title: id,
  completed: false,
  status: "todo",
  createdAt: 0,
  pomodoroCount: 0,
  dueDate: Date.now(),
  ...fields,
});
const noop = vi.fn();

function List() {
  return (
    <TaskList
      tasks={data.tasks}
      activeTaskId={null}
      tags={[]}
      sortType="manual"
      sortTasks={(list) => list}
      onToggle={noop}
      onDelete={noop}
      onSelectTask={noop}
      onUpdate={noop}
      onAddSubTask={noop}
      onToggleSubTask={noop}
      onDeleteSubTask={noop}
      onReorder={noop}
      onStartFocus={useStartOnTask()}
    />
  );
}

const openTasksPage = (activeTaskId: string | null = null) => {
  data.activeTaskId = activeTaskId;
  render(
    <PomodoroProvider>
      <PomodoroBar />
      <List />
    </PomodoroProvider>,
  );
};

const startButtons = () =>
  screen.queryAllByRole("button", { name: "Start focus" });
const wait = (seconds: number) =>
  act(() => {
    vi.advanceTimersByTime(seconds * 1000 + 100);
  });

describe("Pomodoro from the Tasks page", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.clearAllMocks();
    localStorage.clear();
    data.tasks = [makeTask("first"), makeTask("second")];
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it("starts on the chosen task and counts the session for it", () => {
    openTasksPage("first");
    fireEvent.click(startButtons()[1]);

    expect(screen.getByText("🍅 second")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Pause" })).toBeInTheDocument();
    wait(60);
    expect(addSession).toHaveBeenCalledTimes(1);
    expect(addSession.mock.calls[0][0]).toMatchObject({
      type: "work",
      taskId: "second",
    });
  });

  it("starts on the task that is already active", () => {
    openTasksPage("first");
    fireEvent.click(startButtons()[0]);
    expect(screen.getByRole("button", { name: "Pause" })).toBeInTheDocument();
  });

  it("leaves a session under way to its task, even paused", () => {
    openTasksPage();
    fireEvent.click(startButtons()[0]);
    expect(startButtons()).toHaveLength(0);
    fireEvent.click(screen.getByRole("button", { name: "Pause" }));
    expect(startButtons()).toHaveLength(0);
    fireEvent.click(screen.getByRole("button", { name: "Reset" }));
    expect(startButtons()).toHaveLength(2);
  });

  it("ends a running break to focus for the full time", () => {
    openTasksPage("first");
    fireEvent.click(startButtons()[0]);
    wait(60);
    fireEvent.click(screen.getByRole("button", { name: "Start 5 min break" }));
    wait(30);
    expect(screen.getByText("Break Time")).toBeInTheDocument();

    fireEvent.click(startButtons()[1]);
    expect(screen.getByText("Focus Time")).toBeInTheDocument();
    expect(screen.getByText("01:00")).toBeInTheDocument();
    wait(60);
    expect(addSession).toHaveBeenCalledTimes(2);
    expect(addSession.mock.calls[1][0]).toMatchObject({
      type: "work",
      duration: 60,
      taskId: "second",
    });
  });

  it("asks for a task when none is active, without the cancelled ones", () => {
    data.tasks.push(makeTask("dropped", { status: "cancelled" }));
    openTasksPage();
    fireEvent.click(screen.getByRole("button", { name: "Start" }));
    expect(screen.getByText("Select task")).toBeInTheDocument();
    expect(screen.queryByText("dropped")).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: "second" }));
    fireEvent.click(screen.getByRole("button", { name: "Start focus session" }));
    expect(screen.getByText("🍅 second")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Pause" })).toBeInTheDocument();
  });

  it("offers nothing on a finished task", () => {
    data.tasks = [makeTask("done", { completed: true })];
    openTasksPage();
    fireEvent.click(screen.getByRole("button", { name: "Completed (1)" }));
    expect(startButtons()).toHaveLength(0);
  });
});
