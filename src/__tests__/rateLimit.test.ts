import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest, NextResponse } from "next/server";

const counters = vi.hoisted(() => new Map<string, number>());
vi.mock("@/lib/rateLimit", () => ({
  rateLimit: async (identifier: string, { maxRequests }: { maxRequests: number }) => {
    const count = (counters.get(identifier) ?? 0) + 1;
    counters.set(identifier, count);
    return { allowed: count <= maxRequests };
  },
}));

import { withRateLimit } from "@/lib/api/middleware/rateLimit";

const handler = async () => NextResponse.json({});
const call = async (
  tier: "standard" | "generous",
  path: string,
  { method = "GET", userId }: { method?: string; userId?: string } = {},
) => {
  const request = new NextRequest(`http://localhost${path}`, {
    method,
    headers: { "x-forwarded-for": "1.2.3.4" },
  });
  const auth = userId ? { userId } : undefined;
  const response = await withRateLimit(tier)(handler)(
    request,
    {},
    undefined,
    auth,
  );
  return response.status;
};

describe("withRateLimit", () => {
  beforeEach(() => counters.clear());

  it("does not let page views use up the limit of an action", async () => {
    for (let i = 0; i < 20; i++) {
      expect(await call("generous", "/api/notifications", { userId: "a" })).toBe(200);
    }

    expect(
      await call("standard", "/api/notifications", { method: "PUT", userId: "a" }),
    ).toBe(200);
  });

  it("counts two people on the same network separately", async () => {
    for (let i = 0; i < 11; i++) await call("standard", "/api/friends", { userId: "a" });

    expect(await call("standard", "/api/friends", { userId: "a" })).toBe(429);
    expect(await call("standard", "/api/friends", { userId: "b" })).toBe(200);
  });

  it("still counts requests that only differ by the id in the path", async () => {
    const path = (i: number) =>
      `/api/friends/00000000-0000-4000-8000-${String(i).padStart(12, "0")}`;
    for (let i = 0; i < 10; i++) await call("standard", path(i), { userId: "a" });

    expect(await call("standard", path(10), { userId: "a" })).toBe(429);
  });
});
