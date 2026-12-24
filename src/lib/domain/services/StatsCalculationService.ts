import { DOMAINS, getDomainFromSubDomain, Task } from "@/types";

/**
 * A cancelled task is neither done nor to do: it counts in no total.
 */
export function withoutCancelled<T extends { status?: string }>(
  tasks: T[],
): T[] {
  return tasks.filter((task) => task.status !== "cancelled");
}

export interface TaskCompletionStats {
  totalTasks: number;
  completedTasks: number;
  completionRate: number;
  activeTasks: number;
}

export interface DomainDistributionItem {
  domain: string;
  count: number;
  completed: number;
}

export function getTaskCompletionStats(
  tasks: Pick<Task, "completed" | "status">[],
): TaskCompletionStats {
  const countedTasks = withoutCancelled(tasks);
  const completedTasks = countedTasks.filter((task) => task.completed).length;
  const totalTasks = countedTasks.length;
  const completionRate =
    totalTasks > 0 ? Math.round((completedTasks / totalTasks) * 100) : 0;

  return {
    totalTasks,
    completedTasks,
    completionRate,
    activeTasks: totalTasks - completedTasks,
  };
}

export function getDomainDistribution(tasks: Task[]): DomainDistributionItem[] {
  const countedTasks = withoutCancelled(tasks);
  return Object.keys(DOMAINS).map((domainKey) => {
    const domainTasks = countedTasks.filter((task) => {
      if (!task.subDomain) return false;

      try {
        return getDomainFromSubDomain(task.subDomain) === domainKey;
      } catch {
        return false;
      }
    });

    return {
      domain: DOMAINS[domainKey as keyof typeof DOMAINS].name,
      count: domainTasks.length,
      completed: domainTasks.filter((task) => task.completed).length,
    };
  });
}

export function formatHoursMinutesFromSeconds(totalSeconds: number): string {
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  return `${hours}h ${minutes}m`;
}
