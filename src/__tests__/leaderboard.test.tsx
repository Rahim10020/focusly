import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { LeaderboardResponse, LeaderboardUser } from "@/types/leaderboard";

const mocks = vi.hoisted(() => ({
  rpc: vi.fn(),
  router: { push: vi.fn() },
  session: { user: { id: "me", name: "Me" } },
}));

vi.mock("@/hooks/useAuth", () => ({
  useSession: () => ({ data: mocks.session, status: "authenticated" }),
}));
vi.mock("next/navigation", () => ({ useRouter: () => mocks.router }));
vi.mock("@/lib/cache", () => ({
  Cache: { getOrSet: (_key: string, load: () => unknown) => load() },
}));
vi.mock("@/lib/rateLimit", () => ({
  rateLimit: async () => ({ allowed: true }),
}));
vi.mock("@/lib/domain/services/CacheService", () => ({
  CacheService: { getWithTTL: async () => null, set: async () => {} },
}));
vi.mock("@/lib/api/supabase", () => ({
  getAdminSupabaseClient: () => ({ rpc: mocks.rpc }),
}));
vi.mock("@supabase/ssr", () => ({
  createServerClient: () => ({
    auth: { getUser: async () => ({ data: { user: { id: "me" } }, error: null }) },
  }),
}));
vi.mock("next/headers", () => ({
  cookies: async () => ({ getAll: () => [], set: () => {} }),
}));

import LeaderboardPage from "@/app/(app)/leaderboard/page";
import { GET } from "@/app/api/leaderboard/route";

describe("GET /api/leaderboard", () => {
  const row = (id: string, rank: number) => ({
    id,
    rank,
    total_users: 45,
    username: id,
    avatar_url: null,
    total_sessions: 1,
    completed_tasks: 100 - rank,
    total_tasks: 100,
    streak: 0,
    total_focus_time: 0,
    longest_streak: 0,
  });
  const get = async (query: string) => {
    const response = await GET(
      new NextRequest(`http://localhost/api/leaderboard?${query}`, {
        headers: { authorization: "Bearer token" },
      }),
      {},
    );
    return response.json();
  };

  it("ranks on the requested tab and period, and keeps my own rank apart", async () => {
    mocks.rpc.mockResolvedValue({
      data: [row("a", 21), row("b", 22), row("me", 44)],
      error: null,
    });

    const { data, pagination } = await get(
      "page=2&limit=20&sortBy=streak&timeFilter=week",
    );

    expect(mocks.rpc).toHaveBeenCalledWith(
      "get_leaderboard",
      expect.objectContaining({
        p_sort: "streak",
        p_since: expect.any(String),
        p_offset: 20,
        p_user_id: "me",
      }),
    );
    expect(data.users.map(({ id }: LeaderboardUser) => id)).toEqual(["a", "b"]);
    expect(data.currentUser.rank).toBe(44);
    expect(pagination).toMatchObject({ total: 45, totalPages: 3 });
  });

  it("rejects an unknown tab", async () => {
    expect((await get("sortBy=password")).error.code).toBe("VALIDATION_ERROR");
  });
});

describe("LeaderboardPage", () => {
  const user = (id: string, rank: number): LeaderboardUser => ({
    id,
    rank,
    username: id,
    avatar_url: null,
    stats: {
      completed_tasks: 12,
      total_focus_time: 36000,
      streak: 4,
      total_sessions: 1,
      total_tasks: 12,
      longest_streak: 4,
    },
  });
  const fetchMock = vi.fn();
  const lastUrl = () => String(fetchMock.mock.lastCall?.[0]);
  const show = async (
    users: LeaderboardUser[],
    currentUser: LeaderboardUser | null = null,
    total = users.length,
  ) => {
    const body: LeaderboardResponse = {
      data: { users, currentUser },
      pagination: {
        page: 1,
        limit: 20,
        total,
        totalPages: Math.ceil(total / 20),
      },
    };
    fetchMock.mockResolvedValue({ ok: true, json: async () => body });
    render(<LeaderboardPage />);
    await waitFor(() =>
      expect(screen.queryByText("Loading Leaderboard")).not.toBeInTheDocument(),
    );
  };

  beforeEach(() => {
    fetchMock.mockReset();
    vi.stubGlobal("fetch", fetchMock);
  });

  it("shows the list when there are fewer than three people", async () => {
    await show([user("alice", 1), user("bob", 2)]);

    expect(screen.queryByText(/No users found/)).not.toBeInTheDocument();
    expect(screen.getByText("alice")).toBeInTheDocument();
    expect(screen.getByText("bob")).toBeInTheDocument();
  });

  it("shows my rank even when I am on another page", async () => {
    const users = Array.from({ length: 20 }, (_, i) => user(`u${i}`, i + 1));
    await show(users, user("me", 37), 40);

    expect(screen.getByText("#37")).toBeInTheDocument();
  });

  it("goes back to the first page when the tab or the period changes", async () => {
    const users = Array.from({ length: 20 }, (_, i) => user(`u${i}`, i + 1));
    await show(users, null, 60);

    for (const name of ["Focus Time", "This Week"]) {
      await act(async () => {
        fireEvent.click(screen.getByRole("button", { name: "2" }));
      });
      expect(lastUrl()).toContain("page=2");
      await act(async () => {
        fireEvent.click(screen.getByRole("button", { name }));
      });
      expect(lastUrl()).toContain("page=1");
    }
    expect(lastUrl()).toContain("sortBy=time");
    expect(lastUrl()).toContain("timeFilter=week");
  });

  it("writes long focus times in hours", async () => {
    await show([user("alice", 1)]);
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Focus Time" }));
    });

    expect(screen.getByText("10h 0m")).toBeInTheDocument();
  });
});
