"use client";

/**
 * @fileoverview Tasks and sessions shared by every page of the app.
 * A single copy lets the timer record a session whatever the page on screen,
 * and that page shows it right away.
 */

import { createContext, useContext, useEffect, useRef } from "react";
import { usePathname } from "next/navigation";
import { MyLoader } from "@/components/shared/MyLoader";
import { useSession } from "@/hooks/useAuth";
import { useStats } from "@/hooks/useStats";
import { useTasks } from "@/hooks/useTasks";

const TasksContext = createContext<ReturnType<typeof useTasks> | null>(null);
const StatsContext = createContext<ReturnType<typeof useStats> | null>(null);

function DataProvider({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const tasks = useTasks();
  const stats = useStats(tasks.tasks);

  // Each page opens on fresh data, with what other devices have changed
  const { refreshTasks } = tasks;
  const { refreshStats } = stats;
  const loadedPathRef = useRef(pathname);
  useEffect(() => {
    if (loadedPathRef.current === pathname) return;
    loadedPathRef.current = pathname;
    void refreshTasks();
    void refreshStats();
  }, [pathname, refreshTasks, refreshStats]);

  return (
    <TasksContext.Provider value={tasks}>
      <StatsContext.Provider value={stats}>{children}</StatsContext.Provider>
    </TasksContext.Provider>
  );
}

/**
 * Waits for the session: until then, the device may still hold the data of
 * another account.
 */
export function AppDataProvider({ children }: { children: React.ReactNode }) {
  const { status } = useSession();

  if (status === "loading") {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center">
        <MyLoader label="Loading" />
      </div>
    );
  }
  return <DataProvider>{children}</DataProvider>;
}

export function useTasksContext() {
  const context = useContext(TasksContext);
  if (!context) {
    throw new Error("useTasksContext must be used within an AppDataProvider.");
  }
  return context;
}

export function useStatsContext() {
  const context = useContext(StatsContext);
  if (!context) {
    throw new Error("useStatsContext must be used within an AppDataProvider.");
  }
  return context;
}
