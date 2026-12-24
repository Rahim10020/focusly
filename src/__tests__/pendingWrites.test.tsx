import { act, renderHook } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { PomodoroSession, Task } from "@/types";

/** A small database whose answers wait until the test lets them through */
const db = vi.hoisted(() => ({
  tasks: [] as Record<string, unknown>[],
  sessions: [] as Record<string, unknown>[],
  failing: new Set<unknown>(),
  gate: Promise.resolve() as Promise<void>,
}));
const actionError = vi.hoisted(() => vi.fn());

vi.mock("@/hooks/useAuth", () => {
  const session = { data: { user: { id: "u1" } }, status: "authenticated" };
  return { useSession: () => session };
});
vi.mock("@/hooks/useAppToast", () => {
  const toast = { actionError };
  return { useAppToast: () => toast };
});
vi.mock("@/lib/supabase/client", () => {
  type Table = "tasks" | "sessions";
  const query = (table: Table, run: (ids: unknown[]) => unknown) => {
    const ids: unknown[] = [];
    const chain: Record<string, unknown> = {
      then: (resolve: (value: unknown) => void) => resolve(run(ids)),
    };
    for (const step of ["select", "order", "range"]) chain[step] = () => chain;
    chain.eq = (column: string, value: unknown) => {
      if (column === "id") ids.push(value);
      return chain;
    };
    return chain;
  };
  const client = {
    // The rows are read when the request leaves
    rpc: async () => ({ data: structuredClone(db.tasks), error: null }),
    from: (table: Table) => ({
      select: () => query(table, () => ({ data: [...db[table]], error: null })),
      insert: (row: Record<string, unknown>) =>
        query(table, async () => {
          await db.gate;
          db[table].push(row);
          return { error: null };
        }),
      delete: () =>
        query(table, async ([id]) => {
          await db.gate;
          if (db.failing.has(id)) {
            return { error: { code: "42501", message: "refused" } };
          }
          db[table] = db[table].filter((row) => row.id !== id);
          return { error: null };
        }),
    }),
  };
  return { getSupabaseClientOrNull: () => client };
});

import { useStats } from "@/hooks/useStats";
import { useTasks } from "@/hooks/useTasks";

const closeGate = () => {
  let open = () => {};
  db.gate = new Promise((resolve) => (open = resolve));
  return open;
};
const settle = () =>
  act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 0));
  });
const row = (id: string) => ({ id, title: id, created_at: "2026-12-24" });
const titles = (tasks: Task[]) => tasks.map((task) => task.title).sort();

describe("A change that is still being saved", () => {
  beforeEach(() => {
    localStorage.clear();
    vi.clearAllMocks();
    db.tasks = [];
    db.sessions = [];
    db.failing.clear();
    db.gate = Promise.resolve();
  });

  it("keeps a new task on screen when another page opens", async () => {
    const { result } = renderHook(() => useTasks());
    await settle();
    const open = closeGate();
    act(() => {
      void result.current.addTask({ title: "new" });
      void result.current.refreshTasks();
    });
    await settle();
    expect(titles(result.current.tasks)).toEqual(["new"]);

    open();
    await settle();
    expect(titles(result.current.tasks)).toEqual(["new"]);
    expect(result.current.loading).toBe(false);
  });

  it("keeps a new session on screen when another page opens", async () => {
    const { result } = renderHook(() => useStats());
    await settle();
    const open = closeGate();
    const session: PomodoroSession = {
      id: "s1",
      type: "work",
      duration: 1500,
      completed: true,
      startedAt: 0,
    };
    act(() => {
      void result.current.addSession(session);
      void result.current.refreshStats();
    });
    await settle();
    open();
    await settle();
    expect(result.current.sessions).toHaveLength(1);
  });

  it("only brings back the task whose deletion was refused", async () => {
    db.tasks = [row("a"), row("b"), row("c")];
    db.failing.add("b");
    const { result } = renderHook(() => useTasks());
    await settle();
    await act(async () => {
      await Promise.all(["a", "b", "c"].map(result.current.deleteTask));
    });
    expect(titles(result.current.tasks)).toEqual(["b"]);
    expect(actionError).toHaveBeenCalledTimes(1);
  });
});
