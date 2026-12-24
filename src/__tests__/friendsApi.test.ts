import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

type Row = Record<string, unknown>;

// Small in-memory database, enough for the calls made by the friends routes
const db = vi.hoisted(() => {
  const tables: Record<string, Record<string, unknown>[]> = {};
  const read = (row: Record<string, unknown>, column: string) => {
    const [name, key] = column.split("->>");
    const value = row[name];
    return key ? (value as Record<string, unknown> | null)?.[key] : value;
  };
  const from = (table: string) => {
    const filters: ((row: Record<string, unknown>) => boolean)[] = [];
    let action = (rows: Record<string, unknown>[]) => rows;
    const run = () =>
      action((tables[table] ??= []).filter((r) => filters.every((f) => f(r))));
    const query = {
      select: () => query,
      limit: () => query,
      or: () => query,
      eq: (column: string, value: unknown) => {
        filters.push((row) => read(row, column) === value);
        return query;
      },
      in: (column: string, values: unknown[]) => {
        filters.push((row) => values.includes(read(row, column)));
        return query;
      },
      insert: (row: Record<string, unknown>) => {
        const added = { id: `${table}-${tables[table]?.length ?? 0}-new`, ...row };
        action = () => {
          (tables[table] ??= []).push(added);
          return [added];
        };
        return query;
      },
      update: (changes: Record<string, unknown>) => {
        action = (rows) => rows.map((row) => Object.assign(row, changes));
        return query;
      },
      delete: () => {
        action = (rows) => {
          tables[table] = tables[table].filter((row) => !rows.includes(row));
          return rows;
        };
        return query;
      },
      single: async () => ({ data: run()[0] ?? null, error: null }),
      maybeSingle: async () => ({ data: run()[0] ?? null, error: null }),
      then: (resolve: (result: unknown) => void) =>
        resolve({ data: run(), error: null }),
    };
    return query;
  };
  const rpc = vi.fn();
  return { tables, client: { from, rpc }, rpc };
});

vi.mock("@/lib/api/supabase", () => ({
  getAdminSupabaseClient: () => db.client,
  getUserSupabaseClient: () => db.client,
}));
vi.mock("@/lib/rateLimit", () => ({
  rateLimit: async () => ({ allowed: true }),
}));
vi.mock("next/headers", () => ({
  cookies: async () => ({ getAll: () => [], set: () => {} }),
}));
vi.mock("@supabase/ssr", () => ({
  createServerClient: () => ({
    auth: {
      getUser: async (token: string) => ({
        data: { user: { id: token } },
        error: null,
      }),
    },
  }),
}));

import { PUT } from "@/app/api/friends/[id]/route";
import { GET as getUser } from "@/app/api/users/[userId]/route";
import { FriendService } from "@/lib/domain/services/FriendService";

const ADA = "11111111-1111-4111-8111-111111111111";
const GRACE = "22222222-2222-4222-8222-222222222222";
const as = (userId: string) => ({ userId, userEmail: "", sessionToken: userId });
const request = (userId: string, body?: Row) =>
  new NextRequest("http://localhost/api", {
    method: body ? "PUT" : "GET",
    headers: { authorization: `Bearer ${userId}` },
    body: body && JSON.stringify(body),
  });
const answer = (id: string, action: "accept" | "reject") =>
  PUT(request(GRACE, { action }), { params: Promise.resolve({ id }) });

describe("friend requests", () => {
  beforeEach(() => {
    db.tables.profiles = [
      { id: ADA, username: "Ada" },
      { id: GRACE, username: "Grace" },
    ];
    db.tables.friends = [];
    db.tables.notifications = [];
  });

  it("notifies the person who receives the request", async () => {
    await new FriendService(as(ADA)).sendFriendRequest(GRACE);

    expect(db.tables.notifications).toMatchObject([
      {
        user_id: GRACE,
        type: "friend_request",
        message: "Ada sent you a friend request",
      },
    ]);
  });

  it("replaces the request by the answer once accepted", async () => {
    const { id } = await new FriendService(as(ADA)).sendFriendRequest(GRACE);

    expect((await answer(id, "accept")).status).toBe(200);

    expect(db.tables.notifications).toMatchObject([
      {
        user_id: ADA,
        type: "friend_request_accepted",
        message: "Grace accepted your friend request",
      },
    ]);
    expect((await answer(id, "accept")).status).toBe(400);
  });

  it("can be sent again after a refusal, but not twice in a row", async () => {
    const service = new FriendService(as(ADA));
    const { id } = await service.sendFriendRequest(GRACE);
    await answer(id, "reject");

    await expect(service.sendFriendRequest(GRACE)).resolves.toMatchObject({
      status: "pending",
    });
    await expect(service.sendFriendRequest(GRACE)).rejects.toThrow(
      "already exists",
    );
  });
});

describe("GET /api/users/[userId]", () => {
  const stats = {
    user_id: GRACE,
    total_sessions: 3,
    completed_tasks: 5,
    total_tasks: 8,
    streak: 7,
    total_focus_time: 4500,
    longest_streak: 9,
    tasks_completed_today: 1,
  };
  const get = async (viewer: string) => {
    const response = await getUser(request(viewer), {
      params: Promise.resolve({ userId: GRACE }),
    });
    return (await response.json()).data;
  };

  beforeEach(() => {
    db.rpc.mockImplementation(async () => ({ data: [{ ...stats }], error: null }));
    db.tables.profiles = [{ id: GRACE, username: "Grace", avatar_url: null }];
    db.tables.friends = [{ id: "f1", status: "accepted" }];
    db.tables.stat_visibility = [
      { user_id: GRACE, stat_field: "streak", visible_to_friends: false },
    ];
  });

  it("hides from a friend the stats that were turned off", async () => {
    const data = await get(ADA);

    expect(data.isFriend).toBe(true);
    expect(data.stats).toMatchObject({ streak: null, completed_tasks: 5 });
  });

  it("sends no stats to someone who is not a friend", async () => {
    db.tables.friends = [];
    const data = await get(ADA);

    expect(data.isFriend).toBe(false);
    expect(data.stats).toBeNull();
  });

  it("shows everything to the person themselves", async () => {
    expect((await get(GRACE)).stats.streak).toBe(7);
  });
});
