import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Task } from "@/types";

// Outside a browser, save() would write the file in the project folder
vi.mock("jspdf", async (importOriginal) => {
  const original = await importOriginal<typeof import("jspdf")>();
  class UnsavedPDF extends original.default {
    constructor() {
      super();
      this.save = vi.fn(() => this) as unknown as typeof this.save;
    }
  }
  return { ...original, default: UnsavedPDF };
});

const tables = vi.hoisted(() => [] as { body: string[][] }[]);
vi.mock("jspdf-autotable", async (importOriginal) => {
  const original =
    await importOriginal<typeof import("jspdf-autotable")>();
  return {
    ...original,
    default: (...args: Parameters<typeof original.default>) => {
      tables.push(args[1] as { body: string[][] });
      return original.default(...args);
    },
  };
});

const { captureElement } = vi.hoisted(() => ({ captureElement: vi.fn() }));
vi.mock("@/lib/utils/captureElement", () => ({ captureElement }));

import jsPDF from "jspdf";
import { exportCustomAnalyticsToPDF } from "@/lib/domain/services/PDFExportService";
import { exportTasksToPDF } from "@/lib/utils/exportUtils";

const daysAgo = (days: number) =>
  new Date(Date.now() - days * 24 * 60 * 60 * 1000).toISOString();

describe("PDF exports", () => {
  beforeEach(() => {
    tables.length = 0;
  });

  it("exports the task list", () => {
    const task = {
      id: "t1",
      title: "Write report",
      completed: false,
      createdAt: Date.now(),
      pomodoroCount: 0,
      tags: [],
      subTasks: [],
    } as unknown as Task;

    expect(() => exportTasksToPDF([task], "Ada")).not.toThrow();
    expect(tables[0].body[0][0]).toBe("Write report");
  });

  it("only counts the chosen period", async () => {
    await exportCustomAnalyticsToPDF(
      {
        totalFocusTime: 36000,
        totalTasks: 2,
        completedTasks: 2,
        totalSessions: 2,
        streak: 1,
      },
      [
        { id: "1", title: "Recent", status: "done", created_at: daysAgo(3), completed_at: daysAgo(1) },
        { id: "2", title: "Old", status: "done", created_at: daysAgo(90), completed_at: daysAgo(80) },
      ],
      [
        { started_at: daysAgo(1), duration: 5400 },
        { started_at: daysAgo(80), duration: 30600 },
      ],
      "Ada",
      {
        timeRange: "7days",
        includeStats: true,
        includeCharts: false,
        includeInsights: false,
        includeTasks: true,
        format: "detailed",
      },
      [],
      null,
    );

    const [stats, tasks] = tables;
    expect(Object.fromEntries(stats.body)).toMatchObject({
      "Total Sessions": "1",
      "Completed Tasks": "1",
      "Total Focus Time": "1h 30m",
    });
    expect(tasks.body.map(([title]) => title)).toEqual(["Recent"]);
  });

  it("adds the charts in their proportions, and readable insights", async () => {
    captureElement.mockResolvedValue({
      width: 1000,
      height: 1200,
      toDataURL: () => "data:image/png;base64,",
    });
    const addImage = vi
      .spyOn(jsPDF.API as unknown as jsPDF, "addImage")
      .mockImplementation(function (this: jsPDF) {
        return this;
      });
    const chart = document.createElement("div");

    await exportCustomAnalyticsToPDF(
      {
        totalFocusTime: 0,
        totalTasks: 0,
        completedTasks: 0,
        totalSessions: 0,
        streak: 0,
      },
      [],
      [],
      "Ada",
      {
        timeRange: "7days",
        includeStats: false,
        includeCharts: true,
        includeInsights: true,
        includeTasks: false,
        format: "detailed",
      },
      [{ type: "positive", title: "Great", message: "Up", icon: "📈" }],
      chart,
    );

    expect(captureElement).toHaveBeenCalledWith(chart);
    const [, , , y, width, height] = addImage.mock.calls[0] as unknown as [
      string,
      string,
      number,
      number,
      number,
      number,
    ];
    expect(height / width).toBeCloseTo(1.2);
    expect(y + height).toBeLessThanOrEqual(280);
  });
});
