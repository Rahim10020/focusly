import { act, fireEvent, render, screen } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import type { AuthSession } from "@/hooks/useAuth";

const mocks = vi.hoisted(() => ({
  session: null as AuthSession | null,
  updateUser: vi.fn(async (..._args: unknown[]) => ({ error: null })),
  updateProfile: vi.fn(),
  toast: { success: vi.fn(), error: vi.fn(), warning: vi.fn(), info: vi.fn() },
}));

vi.mock("@/hooks/useAuth", () => ({
  useSession: () => ({
    data: mocks.session,
    status: mocks.session ? "authenticated" : "loading",
  }),
}));
vi.mock("next/navigation", () => ({ redirect: vi.fn() }));
vi.mock("@/components/providers/AppDataProvider", () => ({
  useTasksContext: () => ({ tasks: [] }),
  useStatsContext: () => ({ stats: null }),
}));
vi.mock("@/components/providers/ToastProvider", () => ({
  useToastContext: () => mocks.toast,
}));
vi.mock("@/lib/supabase/client", () => ({
  getSupabaseClientOrNull: () => ({
    auth: { updateUser: mocks.updateUser },
    from: () => ({
      update: (changes: unknown) => {
        mocks.updateProfile(changes);
        return { eq: async () => ({ error: null }) };
      },
    }),
  }),
}));

import ProfilePage from "@/app/(app)/profile/page";

it("saves a new name for the account and for the leaderboard", async () => {
  // The session always arrives after the first render
  const { rerender } = render(<ProfilePage />);
  mocks.session = {
    user: { id: "u1", name: "Ada", email: "ada@example.com", image: null },
  };
  rerender(<ProfilePage />);

  fireEvent.click(screen.getByRole("button", { name: "Edit Profile" }));
  const input = screen.getByPlaceholderText("Name");
  expect(input).toHaveValue("Ada");
  fireEvent.change(input, { target: { value: "Ada L." } });
  await act(async () => {
    fireEvent.click(screen.getByRole("button", { name: "Save Changes" }));
  });

  expect(mocks.updateProfile).toHaveBeenCalledWith({
    username: "Ada L.",
    avatar_url: null,
  });
  expect(mocks.updateUser).toHaveBeenCalledWith({
    data: { full_name: "Ada L.", avatar_url: null },
  });
  expect(mocks.toast.success).toHaveBeenCalled();
});
