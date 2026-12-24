import { act, render, renderHook } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { PomodoroSession } from "@/types";

const mocks = vi.hoisted(() => ({
  pathname: "/home",
  insert: vi.fn(),
  rpc: vi.fn(),
}));
vi.mock("next/navigation", () => ({ usePathname: () => mocks.pathname }));
vi.mock("@/hooks/useAuth", () => ({
  useSession: () => ({ data: { user: { id: "u1" } }, status: "authenticated" }),
}));
vi.mock("@/hooks/useAppToast", () => {
  const toast = { actionError: vi.fn() };
  return { useAppToast: () => toast };
});
vi.mock("@/lib/supabase/client", () => {
  const rows = Promise.resolve({ data: [], error: null }) as unknown as Record<
    string,
    () => unknown
  >;
  for (const step of ["select", "eq", "order", "range"]) rows[step] = () => rows;
  const client = {
    rpc: mocks.rpc,
    from: () => ({ ...rows, select: () => rows, insert: mocks.insert }),
  };
  return { getSupabaseClientOrNull: () => client };
});

import { AppDataProvider } from "@/components/providers/AppDataProvider";
import { useStats } from "@/hooks/useStats";

const session: PomodoroSession = {
  id: "s1",
  type: "work",
  duration: 1500,
  completed: true,
  startedAt: 0,
  completedAt: 1500_000,
  taskId: "deleted",
};

describe("Shared tasks and sessions", () => {
  beforeEach(() => {
    localStorage.clear();
    vi.clearAllMocks();
    mocks.rpc.mockResolvedValue({ data: [], error: null });
  });

  it("are read again when another page opens", async () => {
    const page = () => (
      <AppDataProvider>
        <p>page</p>
      </AppDataProvider>
    );
    const { rerender } = render(page());
    await act(async () => {});
    expect(mocks.rpc).toHaveBeenCalledTimes(1);

    mocks.pathname = "/calendar";
    rerender(page());
    await act(async () => {});
    expect(mocks.rpc).toHaveBeenCalledTimes(2);
  });

  it("keep a session whose task was deleted meanwhile", async () => {
    mocks.insert
      .mockResolvedValueOnce({ error: { code: "23503", message: "no task" } })
      .mockResolvedValueOnce({ error: null });
    const { result } = renderHook(() => useStats());
    await act(async () => {});
    await act(async () => {
      await result.current.addSession(session);
    });

    expect(mocks.insert).toHaveBeenCalledTimes(2);
    expect(mocks.insert.mock.calls[1][0]).toMatchObject({
      id: "s1",
      task_id: null,
    });
  });
});
