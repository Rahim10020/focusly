import { describe, it, expect, vi, beforeEach } from "vitest";
import { renderHook, act } from "@testing-library/react";

vi.mock("@/hooks/useAuth", () => ({
  useSession: () => ({
    data: { user: { id: "user-1" } },
    status: "authenticated",
  }),
}));

vi.mock("@/components/providers/ToastProvider", () => ({
  useToastContext: () => ({
    success: vi.fn(),
    error: vi.fn(),
    warning: vi.fn(),
    info: vi.fn(),
  }),
}));

const mockInsert = vi.fn();
const mockUpdate = vi.fn();
const mockDelete = vi.fn();

function thenable(promise: Promise<{ data: any; error: any }>) {
  const chain: any = () => {};
  chain.then = (resolve: any, reject: any) => promise.then(resolve, reject);
  return chain;
}

function queryChain(result: { data: any; error: any } | Promise<{ data: any; error: any }>) {
  const chain: any = () => {};
  const resolved = Promise.resolve(result);
  Object.assign(chain, {
    select: vi.fn(() => chain),
    eq: vi.fn(() => chain),
    order: vi.fn(() => chain),
    single: vi.fn(() => resolved),
  });
  chain.then = (resolve: any, reject: any) => resolved.then(resolve, reject);
  return chain;
}

function mutation(mockFn: ReturnType<typeof vi.fn>) {
  return (payload?: any) => {
    const call = mockFn as (value?: any) => Promise<{ data: any; error: any }>;
    const promise = call(payload);
    const chain = thenable(promise);
    chain.select = () => chain;
    chain.eq = vi.fn(() => chain);
    chain.order = vi.fn(() => chain);
    chain.single = vi.fn(() => promise);
    return chain;
  };
}

vi.mock("@/lib/supabase/client", () => ({
  getSupabaseClientOrNull: vi.fn(() => ({
    from: vi.fn(() => ({
      // Never resolve the initial load query so it can't wipe test state
      select: () => queryChain(new Promise<{ data: any; error: any }>(() => {})),
      insert: mutation(mockInsert),
      update: mutation(mockUpdate),
      delete: mutation(mockDelete),
    })),
  })),
}));

import { useTasks } from "@/hooks/useTasks";

describe("useTasks", () => {
  beforeEach(() => {
    localStorage.clear();
    mockInsert.mockClear();
    mockUpdate.mockClear();
    mockDelete.mockClear();
    mockInsert.mockResolvedValue({
      data: null,
      error: { message: "RLS violation" },
    });
    mockUpdate.mockResolvedValue({
      data: null,
      error: { message: "update failed" },
    });
    mockDelete.mockResolvedValue({ data: null, error: null });
  });

  it("adds a task optimistically and rolls it back when insert fails", async () => {
    const { result } = renderHook(() => useTasks());

    await act(async () => {
      await result.current.addTask({ title: "Test task" });
    });

    // Insert failed -> optimistic task must be rolled back
    expect(result.current.tasks).toHaveLength(0);
  });

  it("still saves tasks while the status column is missing", async () => {
    mockInsert.mockResolvedValueOnce({
      data: null,
      error: { code: "PGRST204", message: "no status column" },
    });
    mockInsert.mockResolvedValue({ data: null, error: null });
    const { result } = renderHook(() => useTasks());

    await act(async () => {
      await result.current.addTask({ title: "Test task" });
    });

    expect(result.current.tasks).toHaveLength(1);
    expect(mockInsert.mock.calls.at(-1)?.[0]).not.toHaveProperty("status");
  });

  it("adds the next task when a recurring one is completed", async () => {
    mockInsert.mockResolvedValue({ data: null, error: null });
    mockUpdate.mockResolvedValue({ data: null, error: null });
    const { result } = renderHook(() => useTasks());
    let id: string | null = null;
    await act(async () => {
      id = await result.current.addTask({
        title: "Arabic",
        isRecurring: true,
        recurrencePattern: "daily",
        recurrenceInterval: 1,
        dueDate: Date.now(),
      });
    });

    await act(async () => {
      await result.current.toggleTask(id!);
    });

    expect(result.current.tasks).toHaveLength(2);
    expect(result.current.tasks.filter((t) => !t.completed)).toHaveLength(1);
  });

  it("generates a stable id that is sent to the db insert", async () => {
    mockInsert.mockResolvedValue({ data: { id: "x" }, error: null });
    const { result } = renderHook(() => useTasks());

    await act(async () => {
      await result.current.addTask({ title: "Stable id" });
    });

    const added = result.current.tasks[0];
    expect(added).toBeDefined();
    const insertPayload = mockInsert.mock.calls[0][0];
    expect(insertPayload.id).toBe(added.id);
  });

  it("rolls back completion toggle when the update fails", async () => {
    mockInsert.mockResolvedValue({ data: { id: "x" }, error: null });
    const { result } = renderHook(() => useTasks());

    await act(async () => {
      await result.current.addTask({ title: "Toggle me" });
    });

    const taskId = result.current.tasks[0]?.id;
    expect(taskId).toBeDefined();

    mockUpdate.mockResolvedValue({
      data: null,
      error: { message: "update failed" },
    });

    await act(async () => {
      await result.current.toggleTask(taskId);
    });

    const after = result.current.tasks.find((t) => t.id === taskId);
    expect(after?.completed).toBe(false);
  });

  it("keeps the completion day of a task completed again", async () => {
    mockInsert.mockResolvedValue({ data: null, error: null });
    mockUpdate.mockResolvedValue({ data: null, error: null });
    const { result } = renderHook(() => useTasks());
    let id: string | null = null;
    await act(async () => {
      id = await result.current.addTask({ title: "Done long ago" });
    });
    await act(async () => {
      await result.current.updateTask(id!, { completed: true, completedAt: 5 });
    });

    await act(async () => {
      await result.current.updateTask(id!, {
        status: "done",
        completed: true,
        completedAt: Date.now(),
      });
    });

    expect(result.current.tasks[0].completedAt).toBe(5);
    expect(mockUpdate.mock.calls.at(-1)?.[0]).not.toHaveProperty(
      "completed_at",
    );
  });

  it("no longer gives the timer a task that was deleted", async () => {
    mockInsert.mockResolvedValue({ data: null, error: null });
    const { result } = renderHook(() => useTasks());
    let id: string | null = null;
    await act(async () => {
      id = await result.current.addTask({ title: "Short lived" });
    });
    act(() => result.current.setActiveTask(id));
    expect(result.current.activeTaskId).toBe(id);

    await act(async () => {
      await result.current.deleteTask(id!);
    });

    expect(result.current.activeTaskId).toBeNull();
  });
});
