import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { TaskHistoryList } from "@/app/(app)/stats/_components/TaskHistoryList";
import type { Task } from "@/types";

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn() }) }));

const task = {
  id: "t1",
  title: "Write the report",
  completed: true,
  completedAt: 1766500000000,
  createdAt: 1766400000000,
  pomodoroCount: 0,
  version: 1,
} as Task;

describe("Deleting a task from Statistics", () => {
  const setup = () => {
    const deleteTask = vi.fn().mockResolvedValue(undefined);
    render(
      <TaskHistoryList
        tasks={[task]}
        updateTask={vi.fn()}
        deleteTask={deleteTask}
      />,
    );
    fireEvent.click(screen.getByRole("button", { name: "Delete" }));
    return deleteTask;
  };
  const footer = () =>
    within(screen.getByRole("button", { name: "Cancel" }).parentElement!);

  it("deletes only once confirmed", async () => {
    const deleteTask = setup();
    expect(screen.getByText(/delete "Write the report"/)).toBeInTheDocument();
    expect(deleteTask).not.toHaveBeenCalled();
    fireEvent.click(footer().getByRole("button", { name: "Delete" }));
    await waitFor(() => expect(deleteTask).toHaveBeenCalledWith("t1"));
    expect(screen.queryByText("Delete Task")).toBeNull();
  });

  it("keeps the task when cancelled", () => {
    const deleteTask = setup();
    fireEvent.click(footer().getByRole("button", { name: "Cancel" }));
    expect(deleteTask).not.toHaveBeenCalled();
    expect(screen.queryByText("Delete Task")).toBeNull();
  });
});
