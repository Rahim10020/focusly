import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";
import {
  endOfMonth,
  startOfDay,
  startOfMonth,
  startOfYear,
  subDays,
  subMonths,
} from "date-fns";
import { DateTimeService } from "@/lib/domain/services/DateTimeService";
import { ExportOptions } from "@/app/(app)/dashboard/_components/ExportPDFModal";
import { captureElement } from "@/lib/utils/captureElement";
import { toPdfText } from "@/lib/utils/pdfText";
import { Insight } from "./InsightService";

interface Stats {
  totalFocusTime: number;
  totalTasks: number;
  completedTasks: number;
  totalSessions: number;
  streak: number;
  longestStreak?: number;
}

interface Task {
  id: string;
  title: string;
  status: string;
  completed_at?: string;
  created_at: string;
}

interface Session {
  started_at: string;
  duration: number;
}

interface JsPdfWithAutoTable extends jsPDF {
  lastAutoTable?: {
    finalY: number;
  };
}

/**
 * First and last moment of the period chosen in the export window.
 */
const getPeriod = (range: string, now: Date): { from: number; to: number } => {
  const to = now.getTime();
  switch (range) {
    case "7days":
      return { from: startOfDay(subDays(now, 6)).getTime(), to };
    case "30days":
      return { from: startOfDay(subDays(now, 29)).getTime(), to };
    case "thisMonth":
      return { from: startOfMonth(now).getTime(), to };
    case "lastMonth": {
      const lastMonth = subMonths(now, 1);
      return {
        from: startOfMonth(lastMonth).getTime(),
        to: endOfMonth(lastMonth).getTime(),
      };
    }
    case "thisYear":
      return { from: startOfYear(now).getTime(), to };
    default:
      return { from: 0, to };
  }
};

const formatDateRange = (range: string): string => {
  const now = new Date();
  switch (range) {
    case "7days":
      return "Last 7 days";
    case "30days":
      return "Last 30 days";
    case "thisMonth":
      return `${now.toLocaleDateString("en-US", { month: "long", year: "numeric" })}`;
    case "lastMonth":
      const lastMonth = new Date(now.getFullYear(), now.getMonth() - 1);
      return `${lastMonth.toLocaleDateString("en-US", { month: "long", year: "numeric" })}`;
    case "thisYear":
      return `Year ${now.getFullYear()}`;
    default:
      return range;
  }
};

export const exportCustomAnalyticsToPDF = async (
  stats: Stats,
  tasks: Task[],
  sessions: Session[],
  userName: string,
  options: ExportOptions,
  insights: Insight[],
  chartElement?: HTMLElement | null,
): Promise<void> => {
  const { from, to } = getPeriod(options.timeRange, new Date());
  const isInPeriod = (date?: string) => {
    if (!date) return false;
    const time = new Date(date).getTime();
    return time >= from && time <= to;
  };
  const periodSessions = sessions.filter((s) => isInPeriod(s.started_at));
  const completedTasks = tasks
    .filter((t) => t.status === "done" && isInPeriod(t.completed_at))
    .sort((a, b) => b.completed_at!.localeCompare(a.completed_at!));

  const doc = new jsPDF();
  let yPosition = 20;

  // Header
  doc.setFontSize(20);
  doc.text("Focusly Productivity Report", 20, yPosition);
  yPosition += 10;

  doc.setFontSize(10);
  doc.text(`User: ${toPdfText(userName)}`, 20, yPosition);
  doc.text(`Period: ${formatDateRange(options.timeRange)}`, 20, yPosition + 5);
  doc.text(
    `Generated on: ${new Date().toLocaleDateString("en-US")}`,
    150,
    yPosition,
  );
  yPosition += 20;

  // Stats if selected
  if (options.includeStats) {
    doc.setFontSize(16);
    doc.text("Statistics", 20, yPosition);
    yPosition += 10;

    const statsData = [
      ["Metric", "Value"],
      ["Total Sessions", periodSessions.length.toString()],
      ["Completed Tasks", completedTasks.length.toString()],
      [
        "Total Focus Time",
        DateTimeService.formatDuration(
          periodSessions.reduce((sum, s) => sum + s.duration, 0),
        ),
      ],
      ["Current Streak", `${stats.streak} days`],
      ["Longest Streak", `${stats.longestStreak || 0} days`],
    ];

    autoTable(doc, {
      startY: yPosition,
      head: [statsData[0]],
      body: statsData.slice(1),
      theme: "grid",
      styles: { fontSize: 10 },
    });

    yPosition =
      ((doc as JsPdfWithAutoTable).lastAutoTable?.finalY ?? yPosition) + 15;
  }

  // Charts si sélectionné
  if (options.includeCharts && chartElement) {
    try {
      const chartCanvas = await captureElement(chartElement);
      const chartImage = chartCanvas.toDataURL("image/png");

      // As wide as the text, keeping the proportions, on one page at most
      const scale = Math.min(170 / chartCanvas.width, 240 / chartCanvas.height);
      const width = chartCanvas.width * scale;
      const height = chartCanvas.height * scale;

      if (yPosition + 10 + height > 280) {
        doc.addPage();
        yPosition = 20;
      }

      doc.setFontSize(16);
      doc.text("Productivity Chart", 20, yPosition);
      yPosition += 10;

      doc.addImage(chartImage, "PNG", 20, yPosition, width, height);
      yPosition += height + 10;
    } catch (error) {
      console.error("Failed to export chart:", error);
    }
  }

  // Insights if selected
  if (options.includeInsights && insights.length > 0) {
    if (yPosition > 200) {
      doc.addPage();
      yPosition = 20;
    }

    doc.setFontSize(16);
    doc.text("Insights & Recommendations", 20, yPosition);
    yPosition += 10;

    insights.forEach((insight) => {
      if (yPosition > 270) {
        doc.addPage();
        yPosition = 20;
      }

      doc.setFontSize(12);
      doc.setFont("helvetica", "bold");
      doc.text(toPdfText(insight.title), 20, yPosition);
      yPosition += 7;

      doc.setFontSize(10);
      doc.setFont("helvetica", "normal");
      const messageLines = doc.splitTextToSize(toPdfText(insight.message), 170);
      doc.text(messageLines, 25, yPosition);
      yPosition += messageLines.length * 5 + 3;

      if (insight.suggestion) {
        doc.setTextColor(100, 100, 100);
        const suggestionLines = doc.splitTextToSize(
          toPdfText(insight.suggestion),
          165,
        );
        doc.text(suggestionLines, 25, yPosition);
        doc.setTextColor(0, 0, 0);
        yPosition += suggestionLines.length * 5;
      }

      yPosition += 5;
    });
  }

  // Tasks if selected
  if (options.includeTasks && tasks.length > 0) {
    doc.addPage();
    yPosition = 20;

    doc.setFontSize(16);
    doc.text("Recent Tasks", 20, yPosition);
    yPosition += 10;

    const recentTasks = completedTasks
      .slice(0, 20)
      .map((t) => [
        toPdfText(t.title).substring(0, 40),
        new Date(t.completed_at || t.created_at).toLocaleDateString("en-US"),
      ]);

    if (recentTasks.length > 0) {
      autoTable(doc, {
        startY: yPosition,
        head: [["Task", "Date"]],
        body: recentTasks,
        theme: "grid",
        styles: { fontSize: 9 },
      });
    }
  }

  // Save
  const filename = `focusly-report-${options.timeRange}-${Date.now()}.pdf`;
  doc.save(filename);
};
