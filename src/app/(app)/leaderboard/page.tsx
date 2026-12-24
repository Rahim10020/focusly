/**
 * @fileoverview Leaderboard page for the Focusly application.
 * Displays global user rankings with tabs for tasks completed,
 * focus time, and streak metrics with pagination support.
 * @module app/leaderboard/page
 */

"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useSession } from "@/hooks/useAuth";
import { useRouter } from "next/navigation";
import Card, { CardContent } from "@/components/ui/Card";
import Button from "@/components/ui/Button";
import { LeaderboardUser, LeaderboardResponse } from "@/types/leaderboard";
import { ROUTES } from "@/constants";
import { API_DYNAMIC_ROUTES } from "@/constants";
import { MyLoader } from "@/components/shared/MyLoader";
import { InfoIcon } from "@/components/shared/icons";
import { CacheService } from "@/lib/domain/services/CacheService";
import { DateTimeService } from "@/lib/domain/services/DateTimeService";
import { readApiError } from "@/lib/utils/apiError";
import { LeaderboardHeader } from "@/app/(app)/leaderboard/_components/LeaderboardHeader";
import { LeaderboardPodium } from "@/app/(app)/leaderboard/_components/LeaderboardPodium";
import { LeaderboardList } from "@/app/(app)/leaderboard/_components/LeaderboardList";
import { LeaderboardPagination } from "@/app/(app)/leaderboard/_components/LeaderboardPagination";
import { LEADERBOARD_DEFAULTS } from "@/constants";

type LeaderboardTab = "tasks" | "time" | "streak";
type LeaderboardTimeFilter = "all" | "month" | "week";

const PODIUM_SIZE = 3;

function getRankSummary(user: LeaderboardUser, tab: LeaderboardTab): string {
  switch (tab) {
    case "tasks":
      return `${user.stats?.completed_tasks ?? 0} tasks completed`;
    case "time":
      return `${DateTimeService.formatDuration(user.stats?.total_focus_time ?? 0)} focused`;
    case "streak":
      return `${user.stats?.streak ?? 0} day streak`;
  }
}

export default function LeaderboardPage() {
  const { data: session, status } = useSession();
  const router = useRouter();
  const [result, setResult] = useState<LeaderboardResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selectedTab, setSelectedTab] = useState<LeaderboardTab>("tasks");
  const [currentPage, setCurrentPage] = useState(1);
  const [timeFilter, setTimeFilter] = useState<LeaderboardTimeFilter>("all");
  const latestRequestRef = useRef(0);
  const userId = session?.user?.id;

  const fetchLeaderboard = useCallback(async () => {
    // A slow answer must not replace the one of a newer filter
    const request = ++latestRequestRef.current;
    const isLatest = () => request === latestRequestRef.current;

    try {
      setLoading(true);
      setError(null);
      const limit = LEADERBOARD_DEFAULTS.PAGE_SIZE;
      const cacheKey = `leaderboard:${userId}:${selectedTab}:${timeFilter}:${currentPage}:${limit}`;
      const cached = await CacheService.getWithTTL<LeaderboardResponse>(
        cacheKey,
        LEADERBOARD_DEFAULTS.CLIENT_CACHE_TTL_MS,
      );
      if (cached) {
        if (isLatest()) setResult(cached);
        return;
      }

      const response = await fetch(
        API_DYNAMIC_ROUTES.LEADERBOARD_WITH_QUERY(
          new URLSearchParams({
            page: String(currentPage),
            limit: String(limit),
            sortBy: selectedTab,
            timeFilter,
          }),
        ),
      );
      if (!response.ok) {
        throw new Error(
          await readApiError(response, "Failed to fetch leaderboard"),
        );
      }
      const { data, pagination } =
        (await response.json()) as LeaderboardResponse;
      if (isLatest()) setResult({ data, pagination });
      await CacheService.set(cacheKey, { data, pagination });
    } catch (err) {
      if (isLatest()) {
        setError(err instanceof Error ? err.message : "An error occurred");
      }
    } finally {
      if (isLatest()) setLoading(false);
    }
  }, [userId, selectedTab, timeFilter, currentPage]);

  useEffect(() => {
    if (status === "loading") return;

    if (!userId) {
      router.push(ROUTES.SIGN_IN);
      return;
    }

    fetchLeaderboard();
  }, [userId, status, router, fetchLeaderboard]);

  // Each ranking starts again from its first page
  const changeTab = (tab: LeaderboardTab) => {
    setSelectedTab(tab);
    setCurrentPage(1);
  };
  const changeTimeFilter = (filter: LeaderboardTimeFilter) => {
    setTimeFilter(filter);
    setCurrentPage(1);
  };

  if (status === "loading" || (loading && !result)) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center">
        <MyLoader label="Loading Leaderboard" />
      </div>
    );
  }

  if (error) {
    return (
      <Card>
        <CardContent className="p-8 text-center">
          <div className="w-16 h-16 rounded-full bg-error/10 mx-auto mb-4 flex items-center justify-center">
            <InfoIcon size={32} className="text-error" />
          </div>
          <p className="text-error mb-4 text-lg">Error: {error}</p>
          <Button onClick={fetchLeaderboard}>Try Again</Button>
        </CardContent>
      </Card>
    );
  }

  const users = result?.data.users ?? [];
  const currentUser = result?.data.currentUser ?? null;
  const pagination = result?.pagination ?? null;
  const showPodium = currentPage === 1 && users.length >= PODIUM_SIZE;
  const listedUsers = showPodium ? users.slice(PODIUM_SIZE) : users;

  return (
    <div>
      <LeaderboardHeader />

      <div className="grid grid-cols-1 md:grid-cols-[220px_1fr] gap-12">
        {/* Left Column: Time Filter (desktop only) */}
        <div className="md:sticky md:top-24 md:self-start">
          <div className="flex md:flex-col gap-2 md:gap-4 flex-wrap md:flex-nowrap">
            <Button
              variant={timeFilter === "all" ? "primary" : "outline"}
              onClick={() => changeTimeFilter("all")}
              size="md"
              disabled={loading}
            >
              All Time
            </Button>
            <Button
              variant={timeFilter === "month" ? "primary" : "outline"}
              onClick={() => changeTimeFilter("month")}
              size="md"
              disabled={loading}
            >
              This Month
            </Button>
            <Button
              variant={timeFilter === "week" ? "primary" : "outline"}
              onClick={() => changeTimeFilter("week")}
              size="md"
              disabled={loading}
            >
              This Week
            </Button>
          </div>
        </div>

        {/* Right Column: Main Content */}
        <div className="space-y-6">
          {/* Your Rank Card */}
          {!loading && currentUser && (
            <Card variant="default" className="relative overflow-hidden">
              <div className="pointer-events-none absolute inset-0 bg-linear-to-r from-primary/10 to-transparent opacity-50"></div>
              <CardContent className="relative py-6">
                <div className="flex flex-col sm:flex-row items-center sm:items-center justify-between gap-4">
                  <div className="flex items-center gap-4">
                    <div className="text-3xl sm:text-4xl font-bold text-primary">
                      #{currentUser.rank}
                    </div>
                    <div>
                      <p className="text-sm text-muted-foreground mb-1">
                        Your Rank
                      </p>
                      <p className="text-lg sm:text-xl font-semibold">
                        {session?.user?.name || "You"}
                      </p>
                    </div>
                  </div>
                  <div className="text-center sm:text-right">
                    <p className="text-sm text-muted-foreground mb-1">
                      Keep going!
                    </p>
                    <p className="text-base sm:text-lg font-semibold">
                      {getRankSummary(currentUser, selectedTab)}
                    </p>
                  </div>
                </div>
              </CardContent>
            </Card>
          )}

          {/* Tabs */}
          <div className="flex gap-2 bg-muted p-1 rounded-2xl">
            <button
              onClick={() => changeTab("tasks")}
              className={`flex-1 py-2 px-4 cursor-pointer rounded-2xl transition-all font-medium ${
                selectedTab === "tasks"
                  ? "bg-primary text-white shadow-lg"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              Tasks
            </button>
            <button
              onClick={() => changeTab("time")}
              className={`flex-1 py-2 px-4 cursor-pointer rounded-2xl transition-all font-medium ${
                selectedTab === "time"
                  ? "bg-primary text-white shadow-lg"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              Focus Time
            </button>
            <button
              onClick={() => changeTab("streak")}
              className={`flex-1 py-2 px-4 cursor-pointer rounded-2xl transition-all font-medium ${
                selectedTab === "streak"
                  ? "bg-primary text-white shadow-lg"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              Streak
            </button>
          </div>

          {loading ? (
            <div className="py-12 flex items-center justify-center">
              <MyLoader label="Loading Leaderboard" />
            </div>
          ) : (
            <>
              {showPodium && (
                <LeaderboardPodium
                  leaderboard={users}
                  selectedTab={selectedTab}
                />
              )}
              {(listedUsers.length > 0 || !showPodium) && (
                <LeaderboardList
                  leaderboard={listedUsers}
                  selectedTab={selectedTab}
                  currentUserId={userId}
                />
              )}
            </>
          )}

          <LeaderboardPagination
            currentPage={currentPage}
            totalPages={pagination?.totalPages || 1}
            loading={loading}
            onPageChange={setCurrentPage}
          />

          {/* Pagination Info */}
          {pagination && pagination.total > 0 && (
            <div className="text-center text-sm text-muted-foreground">
              Showing {(currentPage - 1) * pagination.limit + 1} to{" "}
              {Math.min(currentPage * pagination.limit, pagination.total)} of{" "}
              {pagination.total} users
            </div>
          )}
        </div>
      </div>

      <style>{`
        @keyframes fadeInUp {
          from {
            opacity: 0;
            transform: translateY(20px);
          }
          to {
            opacity: 1;
            transform: translateY(0);
          }
        }
      `}</style>
    </div>
  );
}
