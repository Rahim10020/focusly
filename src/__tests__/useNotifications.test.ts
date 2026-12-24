import { act, renderHook, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

type InsertHandler = (payload: { new: unknown }) => void;
const mocks = vi.hoisted(() => ({
  session: { user: { id: "u1" }, accessToken: "token" },
  toast: { success: vi.fn(), error: vi.fn(), warning: vi.fn(), info: vi.fn() },
  onInsert: null as InsertHandler | null,
}));

vi.mock("@/hooks/useAuth", () => ({
  useSession: () => ({ data: mocks.session, status: "authenticated" }),
}));
vi.mock("@/components/providers/ToastProvider", () => ({
  useToastContext: () => mocks.toast,
}));
vi.mock("@/lib/supabase/client", () => {
  const channel = {
    on: (_: string, filter: { event: string }, handler: InsertHandler) => {
      if (filter.event === "INSERT") mocks.onInsert = handler;
      return channel;
    },
    subscribe: () => channel,
    unsubscribe: vi.fn(),
  };
  return { getSupabaseClientOrNull: () => ({ channel: () => channel }) };
});

import { useNotifications } from "@/hooks/useNotifications";

const notification = (id: string) => ({
  id,
  user_id: "u1",
  type: "friend_request",
  title: "New Friend Request",
  message: "Ada sent you a friend request",
  read: false,
  created_at: "2026-12-24T10:00:00Z",
});
const respond = (body: unknown, ok = true) =>
  vi.fn(async (..._args: unknown[]) => ({ ok, json: async () => body }));

describe("useNotifications", () => {
  const play = vi.spyOn(HTMLMediaElement.prototype, "play");

  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
    play.mockResolvedValue(undefined);
  });

  it("does not bring back what was read or deleted when the session refreshes", async () => {
    vi.stubGlobal("fetch", respond({ data: [notification("a"), notification("b")] }));
    const { result, rerender } = renderHook(() => useNotifications());
    await waitFor(() => expect(result.current.unreadCount).toBe(2));

    await act(() => result.current.markAsRead("a"));
    await act(() => result.current.deleteNotification("b"));
    mocks.session = { ...mocks.session };
    rerender();

    expect(result.current.notifications).toHaveLength(1);
    expect(result.current.unreadCount).toBe(0);
  });

  it("marks everything as read with a single request", async () => {
    const unread = Array.from({ length: 15 }, (_, i) => notification(`n${i}`));
    const fetchMock = respond({ data: unread });
    vi.stubGlobal("fetch", fetchMock);
    const { result } = renderHook(() => useNotifications());
    await waitFor(() => expect(result.current.unreadCount).toBe(15));
    fetchMock.mockClear();

    await act(() => result.current.markAllAsRead());

    expect(fetchMock).toHaveBeenCalledOnce();
    expect(result.current.unreadCount).toBe(0);
  });

  it("announces a new notification once, with a sound", async () => {
    vi.stubGlobal("fetch", respond({ data: [] }));
    const { result } = renderHook(() => useNotifications());
    await waitFor(() => expect(mocks.onInsert).toBeTruthy());

    await act(async () => mocks.onInsert?.({ new: notification("a") }));

    expect(result.current.notifications).toHaveLength(1);
    expect(play).toHaveBeenCalledOnce();
    expect(mocks.toast.info).toHaveBeenCalledWith(
      "New Friend Request",
      "Ada sent you a friend request",
      undefined,
    );
  });

  it("stays silent when sounds are off in the settings", async () => {
    localStorage.setItem("focusly_sound_enabled", "false");
    vi.stubGlobal("fetch", respond({ data: [] }));
    renderHook(() => useNotifications());

    await act(async () => mocks.onInsert?.({ new: notification("a") }));

    expect(play).not.toHaveBeenCalled();
  });

  it("shows the message sent by the server", async () => {
    vi.stubGlobal(
      "fetch",
      respond({ error: { code: "X", message: "Too many requests" } }, false),
    );
    const { result } = renderHook(() => useNotifications());

    await waitFor(() => expect(result.current.error).toBe("Too many requests"));
  });
});
