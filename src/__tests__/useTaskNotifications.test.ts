import { act, renderHook } from "@testing-library/react";
import { existsSync } from "fs";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { STORAGE_KEYS } from "@/constants";

const toast = vi.hoisted(() => ({
  success: vi.fn(),
  error: vi.fn(),
  warning: vi.fn(),
  info: vi.fn(),
}));
vi.mock("@/components/providers/ToastProvider", () => ({
  useToastContext: () => toast,
}));

import { useTaskNotifications } from "@/hooks/useTaskNotifications";

describe("useTaskNotifications", () => {
  const play = vi.spyOn(HTMLMediaElement.prototype, "play");

  beforeEach(() => {
    vi.clearAllMocks();
    play.mockResolvedValue(undefined);
    localStorage.clear();
    localStorage.setItem(
      STORAGE_KEYS.TASKS,
      JSON.stringify([
        { id: "t1", title: "Report", completed: false, dueDate: Date.now() },
      ]),
    );
  });
  afterEach(() => vi.unstubAllGlobals());

  it("reminds once, and not again on the next page", async () => {
    vi.stubGlobal("Notification", { permission: "denied" });
    const first = renderHook(() => useTaskNotifications(true));
    await act(async () => {});
    first.unmount();
    renderHook(() => useTaskNotifications(true));
    await act(async () => {});

    expect(toast.info).toHaveBeenCalledOnce();
    expect(toast.info.mock.calls[0][0]).toBe("Task due today: Report");
  });

  it("uses the service worker on Android, where Notification() throws", async () => {
    class AndroidNotification {
      static permission = "granted";
      constructor() {
        throw new TypeError("Illegal constructor");
      }
    }
    vi.stubGlobal("Notification", AndroidNotification);
    const showNotification = vi.fn(async () => {});
    vi.stubGlobal("navigator", {
      serviceWorker: {
        register: vi.fn(async () => ({})),
        ready: Promise.resolve({ showNotification }),
      },
    });

    renderHook(() => useTaskNotifications(true));
    await act(async () => {});
    await act(async () => {});

    expect(showNotification).toHaveBeenCalledWith(
      "Task due today: Report",
      expect.objectContaining({ tag: "t1" }),
    );
    expect(existsSync("public/sw.js")).toBe(true);
  });

  it("plays sound files that exist", async () => {
    const sources: string[] = [];
    play.mockImplementation(async function (this: HTMLMediaElement) {
      sources.push(new URL(this.src, "http://localhost").pathname);
    });
    const { playNotificationSound } = await import(
      "@/lib/utils/notificationSounds"
    );
    for (const type of ["achievement", "task", "friend", "default"] as const) {
      await playNotificationSound(type);
    }

    expect(sources).toHaveLength(4);
    sources.forEach((path) => expect(existsSync(`public${path}`)).toBe(true));
  });
});
