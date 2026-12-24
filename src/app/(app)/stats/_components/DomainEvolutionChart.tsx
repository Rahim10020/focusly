/**
 * @fileoverview Domain evolution chart component that visualizes progress
 * across different life domains using radar charts and bar charts.
 */

"use client";

import { Task, DOMAINS, Domain, getDomainFromSubDomain } from "@/types";
import { withoutCancelled } from "@/lib/domain/services/StatsCalculationService";
import {
  RadarChart,
  PolarGrid,
  PolarAngleAxis,
  PolarRadiusAxis,
  Radar,
  ResponsiveContainer,
  Tooltip,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Cell,
} from "recharts";

/**
 * Props for the DomainEvolutionChart component.
 */
interface DomainEvolutionChartProps {
  /** Array of tasks to analyze by domain */
  tasks: Task[];
}

/**
 * Custom tooltip component for domain charts
 */
interface DomainTooltipProps {
  active?: boolean;
  payload?: Array<{
    payload: {
      fullDomain: string;
      completionRate: number;
      completed: number;
      total: number;
      pomodoros: number;
      score: number;
    };
  }>;
}

const CustomTooltip = ({ active, payload }: DomainTooltipProps) => {
  if (active && payload && payload.length) {
    const data = payload[0].payload;
    return (
      <div className="bg-card border border-border rounded-lg p-3 shadow-lg">
        <p className="text-sm font-medium mb-2">{data.fullDomain}</p>
        <div className="space-y-1 text-xs">
          <div>Completion Rate: {data.completionRate}%</div>
          <div>
            Tasks: {data.completed}/{data.total}
          </div>
          <div>Pomodoros: {data.pomodoros}</div>
          <div>Overall Score: {data.score}</div>
        </div>
      </div>
    );
  }
  return null;
};

/**
 * Displays domain-specific progress using multiple chart visualizations.
 * Includes a radar chart for life balance overview, bar charts for task
 * completion by domain, and summary cards with detailed statistics.
 * Uses shared CSS tokens so light and dark themes stay in sync automatically.
 */
export default function DomainEvolutionChart({
  tasks,
}: DomainEvolutionChartProps) {
  // Calculate domain statistics
  const countedTasks = withoutCancelled(tasks);
  const domainStats = Object.keys(DOMAINS).map((domainKey) => {
    const domain = domainKey as Domain;
    const domainInfo = DOMAINS[domain];

    const domainTasks = countedTasks.filter((task) => {
      if (!task.subDomain) return false;
      try {
        return getDomainFromSubDomain(task.subDomain) === domain;
      } catch {
        return false;
      }
    });

    const completedTasks = domainTasks.filter((t) => t.completed).length;
    const totalTasks = domainTasks.length;
    const completionRate =
      totalTasks > 0 ? (completedTasks / totalTasks) * 100 : 0;
    const totalPomodoros = domainTasks.reduce(
      (sum, t) => sum + t.pomodoroCount,
      0,
    );

    return {
      domain: domainInfo.name
        .replace(" (Physical & Mental)", "")
        .replace(" & ", "\n& "),
      fullDomain: domainInfo.name,
      completionRate: Math.round(completionRate),
      completed: completedTasks,
      total: totalTasks,
      pomodoros: totalPomodoros,
      // The chart goes from 0 to 100
      score: Math.min(
        100,
        Math.round((completionRate + totalPomodoros * 2) / 2),
      ),
    };
  });

  return (
    <div className="space-y-6">
      {/* Radar Chart - Overall Balance */}
      <div className="bg-card p-6 rounded-xl border border-border">
        <h3 className="text-2xl font-medium mb-1">Life Balance Radar</h3>
        <p className="text-lg max-w-100 text-muted-foreground mb-4">
          Visual representation of your progress across all life domains
        </p>
        <ResponsiveContainer width="100%" height={400}>
          <RadarChart data={domainStats} outerRadius="75%">
            <PolarGrid stroke="var(--input-border)" />
            <PolarAngleAxis
              dataKey="domain"
              tick={(props: any) => {
                const { x, y, textAnchor, payload, cy } = props;
                const value = payload?.value;
                const isTop = y < cy;
                const isBottom = y > cy;

                return (
                  <text
                    x={x}
                    y={y}
                    textAnchor={textAnchor}
                    fill="var(--foreground)"
                    fontSize={16}
                    dy={isTop ? -12 : isBottom ? 12 : 4}
                  >
                    {value}
                  </text>
                );
              }}
            />
            <PolarRadiusAxis
              angle={90}
              domain={[0, 100]}
              tick={{
                fill: "var(--muted-foreground)",
                fontSize: 13,
              }}
            />
            <Radar
              name="Score"
              dataKey="score"
              stroke="var(--brand-primary)"
              fill="var(--brand-primary)"
              fillOpacity={0.3}
              strokeWidth={2}
            />
            <Radar
              name="Completion"
              dataKey="completionRate"
              stroke="var(--brand-accent)"
              fill="var(--brand-accent)"
              fillOpacity={0.1}
              strokeWidth={2}
              strokeDasharray="5 5"
            />
            <Tooltip content={<CustomTooltip />} />
          </RadarChart>
        </ResponsiveContainer>

        {/* little footer */}
        <div className="mt-4 flex items-center justify-center gap-6 text-xs">
          <div className="flex items-center gap-2">
            <div className="w-3 h-3 rounded-full bg-primary"></div>
            <span>Overall Score</span>
          </div>
          <div className="flex items-center gap-2">
            <div className="w-3 h-3 rounded-full bg-brand-accent"></div>
            <span>Completion Rate</span>
          </div>
        </div>
      </div>

      {/* Bar Chart - Tasks by Domain */}
      <div className="bg-card p-6 rounded-xl border border-border">
        <h3 className="text-2xl font-medium mb-8">
          Tasks Completion by Domain
        </h3>
        <ResponsiveContainer width="100%" height={350}>
          <BarChart data={domainStats}>
            <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
            <XAxis
              dataKey="domain"
              className="text-xs"
              tick={{ fill: "var(--muted-foreground)", fontSize: 16 }}
              angle={-8}
              textAnchor="end"
              height={100}
              interval={0}
            />
            <YAxis
              className="text-xs"
              tick={{ fill: "var(--muted-foreground)" }}
            />
            <Tooltip
              content={<CustomTooltip />}
              cursor={{ fill: "var(--muted)" }}
            />
            <Bar
              dataKey="total"
              fill="var(--muted)"
              name="Total"
              radius={[4, 4, 0, 0]}
            />
            <Bar
              dataKey="completed"
              fill="var(--brand-primary)"
              name="Completed"
              radius={[4, 4, 0, 0]}
            />
          </BarChart>
        </ResponsiveContainer>
      </div>

      {/* Completion Rate Breakdown */}
      <div className="bg-card p-6 rounded-xl border border-border">
        <h3 className="text-2xl font-medium mb-8">Completion Rate Breakdown</h3>
        <ResponsiveContainer width="100%" height={250}>
          <BarChart data={domainStats} layout="vertical">
            <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
            <XAxis
              type="number"
              domain={[0, 100]}
              tick={{ fill: "var(--muted-foreground)" }}
            />
            <YAxis
              type="category"
              dataKey="domain"
              width={120}
              tick={{ fill: "var(--muted-foreground)", fontSize: 11 }}
            />
            <Tooltip
              content={<CustomTooltip />}
              cursor={{ fill: "var(--muted)" }}
            />
            <Bar dataKey="completionRate" radius={[0, 8, 8, 0]}>
              {domainStats.map((entry, index) => (
                <Cell
                  key={`cell-${index}`}
                  fill={
                    entry.completionRate >= 75
                      ? "var(--brand-accent)"
                      : entry.completionRate >= 50
                        ? "var(--brand-primary)"
                        : entry.completionRate >= 25
                          ? "var(--brand-secondary)"
                          : "var(--error)"
                  }
                />
              ))}
            </Bar>
          </BarChart>
        </ResponsiveContainer>
        <div className="mt-4 flex items-center justify-center gap-4 text-xs flex-wrap">
          <div className="flex items-center gap-2">
            <div className="w-3 h-3 rounded-full bg-brand-accent"></div>
            <span>≥75%</span>
          </div>
          <div className="flex items-center gap-2">
            <div className="w-3 h-3 rounded-full bg-primary"></div>
            <span>50-74%</span>
          </div>
          <div className="flex items-center gap-2">
            <div className="w-3 h-3 rounded-full bg-brand-secondary"></div>
            <span>25-49%</span>
          </div>
          <div className="flex items-center gap-2">
            <div className="w-3 h-3 rounded-full bg-error"></div>
            <span>&lt;25%</span>
          </div>
        </div>
      </div>

      {/* Domain Summary Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {domainStats.map((stat, index) => (
          <div
            key={index}
            className="bg-card p-4 rounded-xl border border-border hover:shadow-sm transition-shadow"
          >
            <div className="flex items-start justify-between mb-3">
              <h4 className="text-xl font-medium">{stat.fullDomain}</h4>
              <div className="text-xs font-bold px-2 py-1 rounded-full bg-primary/10 text-primary">
                {stat.completionRate}%
              </div>
            </div>
            <div className="space-y-2 text-lg text-muted-foreground">
              <div className="flex justify-between">
                <span>Tasks Completed</span>
                <span className="font-medium text-foreground">
                  {stat.completed}/{stat.total}
                </span>
              </div>
              <div className="flex justify-between">
                <span>Pomodoros</span>
                <span className="font-medium text-foreground">
                  {stat.pomodoros}
                </span>
              </div>
              <div className="flex justify-between">
                <span>Overall Score</span>
                <span className="font-medium text-foreground">
                  {stat.score}
                </span>
              </div>
            </div>
            <div className="mt-3 w-full bg-muted rounded-full h-2">
              <div
                className="bg-primary h-2 rounded-full transition-all"
                style={{ width: `${stat.completionRate}%` }}
              ></div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
