import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Task } from "@/types";

const mocks = vi.hoisted(() => ({
  push: vi.fn(),
  params: new URLSearchParams(),
  resend: vi.fn(),
  verifyOtp: vi.fn(),
  session: null as unknown,
}));
vi.mock("next/navigation", () => {
  const router = { push: mocks.push };
  return {
    useRouter: () => router,
    useSearchParams: () => mocks.params,
  };
});
vi.mock("@/hooks/useSound", () => ({
  useSound: () => ({ playWorkComplete: vi.fn() }),
}));
vi.mock("@/hooks/useAppToast", () => {
  const toast = { actionError: vi.fn() };
  return { useAppToast: () => toast };
});
vi.mock("@/lib/supabase/client", () => ({
  getSupabaseClientOrNull: () => ({
    auth: {
      getSession: async () => ({ data: { session: mocks.session } }),
      resend: mocks.resend,
      verifyOtp: mocks.verifyOtp,
    },
  }),
}));

import CalendarView from "@/app/(app)/calendar/_components/CalendarView";
import QuickAddTask from "@/app/(app)/tasks/_components/forms/QuickAddTask";
import TaskItem from "@/app/(app)/tasks/_components/items/TaskItem";
import TasksView from "@/app/(app)/tasks/_components/views/TasksView";
import VerifyEmail from "@/app/(auth)/verify-email/page";
import { Logger } from "@/lib/logger";
import { createCSVBlob } from "@/lib/utils/csv-helpers";

const noop = vi.fn();
const makeTask = (id: string): Task => ({
  id,
  title: id,
  completed: false,
  status: "todo",
  createdAt: 0,
  pomodoroCount: 0,
  dueDate: Date.now(),
});
const handlers = {
  tags: [],
  onToggle: noop,
  onDelete: noop,
  onUpdate: noop,
  onAddSubTask: noop,
  onToggleSubTask: noop,
  onDeleteSubTask: noop,
};

beforeEach(() => {
  vi.clearAllMocks();
  localStorage.clear();
});

describe("Selection of tasks", () => {
  const view = (tasks: Task[], showSortOptions: boolean) => (
    <TasksView
      {...handlers}
      tasks={tasks}
      activeTaskId={null}
      onSelectTask={noop}
      onReorder={noop}
      onEditTask={noop}
      showSortOptions={showSortOptions}
    />
  );
  const selectors = (container: HTMLElement) =>
    container.querySelectorAll<HTMLElement>("button.rounded.border-2");

  it("is not offered on Home, where nothing can be done with it", async () => {
    const { container } = render(view([makeTask("a")], false));
    await screen.findAllByText("a");
    expect(selectors(container)).toHaveLength(0);
  });

  it("forgets a task once it is deleted", async () => {
    const { container, rerender } = render(
      view([makeTask("a"), makeTask("b")], true),
    );
    await screen.findAllByText("a");
    selectors(container).forEach((button, index) => {
      // Each task has one for phones and one for computers
      if (index % 2 === 0) fireEvent.click(button);
    });
    expect(screen.getByText("2 selected")).toBeInTheDocument();
    rerender(view([makeTask("b")], true));
    expect(screen.getByText("1 selected")).toBeInTheDocument();
  });
});

describe("Form of a task", () => {
  it.each([false, true])("opens above the page (phone: %s)", async (matches) => {
    vi.spyOn(window, "matchMedia").mockReturnValue({
      matches,
      addEventListener: noop,
      removeEventListener: noop,
    } as unknown as MediaQueryList);
    const { container } = render(
      <TaskItem {...handlers} task={makeTask("a")} isActive={false} onSelect={noop} />,
    );
    fireEvent.click(screen.getByTitle("View details"));
    const save = screen.getByRole("button", { name: "Save Changes" });
    expect(container.contains(save)).toBe(false);
    expect(save.closest(".fixed.inset-0")).not.toBeNull();
    vi.restoreAllMocks();
  });
});

describe("Quick task", () => {
  const type = (title: string) => {
    fireEvent.click(screen.getByText("Quick task"));
    const field = screen.getByPlaceholderText("Add a task...");
    fireEvent.change(field, { target: { value: title } });
    fireEvent.keyDown(field, { key: "Enter" });
  };

  it("gives the title back when it could not be saved", async () => {
    render(<QuickAddTask onAdd={async () => null} />);
    type("Call Ada");
    expect(await screen.findByDisplayValue("Call Ada")).toBeInTheDocument();
  });

  it("closes once saved", async () => {
    render(<QuickAddTask onAdd={async () => "id"} />);
    type("Call Ada");
    await act(async () => {});
    expect(screen.queryByDisplayValue("Call Ada")).toBeNull();
  });

  it("is added once in the calendar, even with two Enter", async () => {
    const onCreateTask = vi.fn(() => new Promise<boolean>(() => {}));
    render(<CalendarView tasks={[]} onCreateTask={onCreateTask} />);
    fireEvent.click(screen.getAllByRole("button", { name: "15" })[0]);
    const field = screen.getByPlaceholderText("Task title...");
    fireEvent.change(field, { target: { value: "Call Ada" } });
    fireEvent.keyDown(field, { key: "Enter" });
    fireEvent.keyDown(field, { key: "Enter" });
    expect(onCreateTask).toHaveBeenCalledTimes(1);
  });
});

describe("Verification of the email", () => {
  const open = async (query: string) => {
    mocks.params = new URLSearchParams(query);
    render(<VerifyEmail />);
    await act(async () => {});
  };

  it("offers a new link when this one has expired", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    mocks.verifyOtp.mockResolvedValue({
      data: {},
      error: new Error("Token has expired"),
    });
    mocks.resend.mockResolvedValue({ error: null });
    await open("token_hash=t&type=email");
    expect(mocks.verifyOtp).toHaveBeenCalledWith({
      type: "email",
      token_hash: "t",
    });
    expect(screen.getByText("Email Not Verified")).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText("Email"), {
      target: { value: "ada@example.com" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Resend Email" }));
    await act(async () => {});
    expect(mocks.resend.mock.calls[0][0]).toMatchObject({
      email: "ada@example.com",
    });
    expect(screen.getByText(/new verification email/)).toBeInTheDocument();
  });

  it("sends to the sign in page when opened in another browser", async () => {
    await open("code=abc");
    expect(screen.getByText("Email Verified!")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Continue" }));
    await act(async () => {});
    expect(mocks.push).toHaveBeenCalledWith("/signin");
  });
});

describe("What leaves the app", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  it("keeps the accents of a CSV in Excel", async () => {
    const bytes = new Uint8Array(await createCSVBlob("Tâche").arrayBuffer());
    expect([...bytes.slice(0, 3)]).toEqual([0xef, 0xbb, 0xbf]);
  });

  it("prints the errors of the server in production", () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubGlobal("window", undefined);
    const print = vi.spyOn(console, "error").mockImplementation(() => {});
    new Logger().error("Unhandled API Error", new Error("no key"));
    expect(print.mock.calls[0][0]).toContain("no key");
    print.mockRestore();
  });
});
