import { useState } from "react";
import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import QuickAddTask from "@/app/(app)/tasks/_components/forms/QuickAddTask";
import ScheduleDuration from "@/app/(app)/tasks/_components/forms/ScheduleDuration";
import TaskList from "@/app/(app)/tasks/_components/board/TaskList";
import type { Task } from "@/types";

vi.mock("@/hooks/useSound", () => ({
  useSound: () => ({ playWorkComplete: vi.fn() }),
}));

const noop = vi.fn();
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

const renderList = (
  tasks: Task[],
  props: Partial<React.ComponentProps<typeof TaskList>> = {},
) =>
  render(
    <TaskList
      tasks={tasks}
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
      {...props}
    />,
  );

describe("Moving a task in the list", () => {
  const renderRows = () => {
    const onReorder = vi.fn();
    const { container } = renderList([makeTask("a"), makeTask("b")], {
      onReorder,
    });
    const [a, b] = container.querySelectorAll(".space-y-2 > [draggable]");
    return { onReorder, a, b };
  };

  it("moves the task that is dropped on another one", () => {
    const { onReorder, a, b } = renderRows();
    fireEvent.dragStart(a);
    fireEvent.dragOver(b);
    fireEvent.drop(b);
    fireEvent.dragEnd(a);
    expect(onReorder.mock.calls).toEqual([["a", "b"]]);
  });

  it("draws the line on the side where the task will land", () => {
    const { a, b } = renderRows();
    fireEvent.dragStart(a);
    fireEvent.dragOver(b);
    expect(b).toHaveClass("border-b-2");
    fireEvent.dragEnd(a);
    fireEvent.dragStart(b);
    fireEvent.dragOver(a);
    expect(a).toHaveClass("border-t-2");
  });

  it("moves nothing when dropped back on its place", () => {
    const { onReorder, a, b } = renderRows();
    fireEvent.dragStart(a);
    fireEvent.dragOver(b);
    fireEvent.dragOver(a);
    fireEvent.drop(a);
    fireEvent.dragEnd(a);
    expect(onReorder).not.toHaveBeenCalled();
  });

  it("moves nothing when the drag is cancelled", () => {
    const { onReorder, a, b } = renderRows();
    fireEvent.dragStart(a);
    fireEvent.dragOver(b);
    fireEvent.dragEnd(a);
    expect(onReorder).not.toHaveBeenCalled();
  });
});

describe("Tabs of the list on Home", () => {
  it("count every task and only shorten what is shown", () => {
    const tasks = Array.from({ length: 7 }, (_, i) => makeTask(`today ${i}`));
    tasks.push(
      makeTask("late", { dueDate: Date.now() - 3 * 86_400_000 }),
      makeTask("finished", { completed: true }),
    );
    renderList(tasks, { previewCount: 5 });

    for (const label of ["Today (7)", "Others (1)", "Completed (1)"]) {
      expect(screen.getByRole("button", { name: label })).toBeInTheDocument();
    }
    expect(screen.queryAllByText("today 5")).toHaveLength(0);
    fireEvent.click(screen.getByRole("button", { name: "View 2 more tasks" }));
    expect(screen.queryAllByText("today 5").length).toBeGreaterThan(0);

    fireEvent.click(screen.getByRole("button", { name: "Completed (1)" }));
    expect(screen.queryAllByText("finished").length).toBeGreaterThan(0);
    expect(screen.queryByRole("button", { name: /more task/ })).toBeNull();
  });
});

describe("Duration of a task", () => {
  function Form() {
    const [end, setEnd] = useState("10:00");
    const [duration, setDuration] = useState("45");
    return (
      <ScheduleDuration
        startDate=""
        dueDate=""
        startTime="09:00"
        endTime={end}
        estimatedDuration={duration}
        onStartDateChange={noop}
        onDueDateChange={noop}
        onStartTimeChange={noop}
        onEndTimeChange={setEnd}
        onDurationChange={setDuration}
      />
    );
  }

  it("stays as typed until one of the times changes", () => {
    render(<Form />);
    const duration = screen.getByLabelText("Duration in minutes");
    expect(duration).toHaveValue("45");

    fireEvent.click(screen.getByRole("button", { name: /End time/ }));
    fireEvent.change(screen.getByLabelText(/Time, for example/), {
      target: { value: "10:30" },
    });
    expect(duration).toHaveValue("90");
  });
});

describe("Shortcut of the quick task field", () => {
  it("opens the field with N, not while typing elsewhere", () => {
    render(
      <>
        <input aria-label="other" />
        <QuickAddTask onAdd={noop} shortcut="n" />
      </>,
    );
    fireEvent.keyDown(screen.getByLabelText("other"), { key: "n" });
    expect(screen.queryByPlaceholderText("Add a task...")).toBeNull();

    fireEvent.keyDown(document.body, { key: "n" });
    expect(screen.getByPlaceholderText("Add a task...")).toHaveFocus();
  });
});
