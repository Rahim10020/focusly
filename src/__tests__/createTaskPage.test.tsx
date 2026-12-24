import { act, fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  router: { push: vi.fn(), replace: vi.fn(), back: vi.fn() },
  addTask: vi.fn(),
}));

vi.mock("next/navigation", () => ({
  useRouter: () => mocks.router,
  usePathname: () => "/create-task",
  useSearchParams: () => new URLSearchParams(),
}));
vi.mock("@/hooks/useAuth", () => ({
  useSession: () => ({ data: { user: { id: "u1" } }, status: "authenticated" }),
}));
vi.mock("@/hooks/useIsMobile", () => ({ useIsMobile: () => false }));
vi.mock("@/components/providers/AppDataProvider", () => ({
  useTasksContext: () => ({ tasks: [], addTask: mocks.addTask }),
}));
vi.mock("@/components/providers/ToastProvider", () => ({
  useToastContext: () => ({
    success: vi.fn(),
    error: vi.fn(),
    warning: vi.fn(),
    info: vi.fn(),
  }),
}));

import CreateTaskPage from "@/app/(app)/create-task/page";

describe("CreateTaskPage", () => {
  const fillAndSave = async () => {
    const { container } = render(<CreateTaskPage />);
    fireEvent.change(container.querySelector('input[type="text"]')!, {
      target: { value: "Arabic" },
    });
    fireEvent.click(screen.getByRole("checkbox", { name: /recurring|repeat/i }));
    const save = screen
      .getAllByRole("button")
      .find((button) => /create|add task|save/i.test(button.textContent ?? ""))!;
    await act(async () => {
      fireEvent.click(save);
    });
  };

  beforeEach(() => vi.clearAllMocks());

  it("keeps the repetition and only leaves once the task is saved", async () => {
    let finishSaving = (_id: string | null) => {};
    mocks.addTask.mockReturnValue(
      new Promise((resolve) => (finishSaving = resolve)),
    );
    await fillAndSave();

    expect(mocks.addTask).toHaveBeenCalledWith(
      expect.objectContaining({ title: "Arabic", isRecurring: true }),
    );
    expect(mocks.router.push).not.toHaveBeenCalled();

    await act(async () => finishSaving("t1"));
    expect(mocks.router.push).toHaveBeenCalledWith("/tasks?added=t1");
  });

  it("stays on the form when saving fails", async () => {
    mocks.addTask.mockResolvedValue(null);
    await fillAndSave();

    expect(mocks.router.push).not.toHaveBeenCalled();
    expect(screen.getByDisplayValue("Arabic")).toBeInTheDocument();
  });
});
