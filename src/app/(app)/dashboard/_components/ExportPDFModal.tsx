"use client";

import { useState } from "react";
import Modal from "@/components/shared/Modal";
import Button from "@/components/ui/Button";
import Checkbox from "@/components/ui/Checkbox";
import Radio from "@/components/ui/Radio";
import Select from "@/components/ui/Select";
import { useAppToast } from "@/hooks/useAppToast";

export interface ExportOptions {
  includeStats: boolean;
  includeCharts: boolean;
  includeInsights: boolean;
  includeTasks: boolean;
  timeRange: string;
  format: "detailed" | "summary";
}

const TIME_RANGES = [
  { value: "7days", label: "Last 7 days" },
  { value: "30days", label: "Last 30 days" },
  { value: "thisMonth", label: "This month" },
  { value: "lastMonth", label: "Last month" },
  { value: "thisYear", label: "This year" },
];

interface ExportPDFModalProps {
  open: boolean;
  onClose: () => void;
  onExport: (options: ExportOptions) => Promise<void>;
}

export default function ExportPDFModal({
  open,
  onClose,
  onExport,
}: ExportPDFModalProps) {
  const [options, setOptions] = useState<ExportOptions>({
    includeStats: true,
    includeCharts: true,
    includeInsights: true,
    includeTasks: false,
    timeRange: "30days",
    format: "detailed",
  });
  const [isExporting, setIsExporting] = useState(false);
  const { actionError } = useAppToast();

  const handleExport = async () => {
    setIsExporting(true);
    try {
      await onExport(options);
      onClose();
    } catch (error) {
      console.error("Export failed:", error);
      actionError(error, "Failed to export the PDF.");
    } finally {
      setIsExporting(false);
    }
  };

  return (
    <Modal
      isOpen={open}
      onClose={onClose}
      title="Customize PDF Export"
      size="lg"
      footer={
        <div className="flex justify-end gap-2">
          <Button variant="outline" onClick={onClose} disabled={isExporting}>
            Cancel
          </Button>
          <Button onClick={handleExport} disabled={isExporting}>
            {isExporting ? "Exporting..." : "Generate PDF"}
          </Button>
        </div>
      }
    >
      <div className="space-y-6">
        {/* Sections to include */}
        <div className="space-y-3">
          <label className="text-base font-semibold block">
            Sections to Include
          </label>

          <div className="flex items-center space-x-2">
            <Checkbox
              id="stats"
              checked={options.includeStats}
              onChange={(e) =>
                setOptions({ ...options, includeStats: e.target.checked })
              }
            />
            <label htmlFor="stats" className="text-sm cursor-pointer">
              General Statistics
            </label>
          </div>

          <div className="flex items-center space-x-2">
            <Checkbox
              id="charts"
              checked={options.includeCharts}
              onChange={(e) =>
                setOptions({ ...options, includeCharts: e.target.checked })
              }
            />
            <label htmlFor="charts" className="text-sm cursor-pointer">
              Productivity Charts
            </label>
          </div>

          <div className="flex items-center space-x-2">
            <Checkbox
              id="insights"
              checked={options.includeInsights}
              onChange={(e) =>
                setOptions({ ...options, includeInsights: e.target.checked })
              }
            />
            <label htmlFor="insights" className="text-sm cursor-pointer">
              Insights & Recommendations
            </label>
          </div>

          <div className="flex items-center space-x-2">
            <Checkbox
              id="tasks"
              checked={options.includeTasks}
              onChange={(e) =>
                setOptions({ ...options, includeTasks: e.target.checked })
              }
            />
            <label htmlFor="tasks" className="text-sm cursor-pointer">
              Recent Tasks List
            </label>
          </div>
        </div>

        {/* Time Range */}
        <div className="space-y-2">
          <label htmlFor="timeRange" className="text-base font-semibold block">
            Time Range
          </label>
          <Select
            id="timeRange"
            aria-label="Time Range"
            value={options.timeRange}
            options={TIME_RANGES}
            onChange={(timeRange) => setOptions({ ...options, timeRange })}
          />
        </div>

        {/* Format */}
        <div className="space-y-2">
          <label className="text-base font-semibold block">Report Format</label>
          <div className="space-y-2">
            <div className="flex items-center space-x-2">
              <Radio
                id="detailed"
                name="format"
                value="detailed"
                checked={options.format === "detailed"}
                onChange={() => setOptions({ ...options, format: "detailed" })}
              />
              <label htmlFor="detailed" className="text-sm cursor-pointer">
                Detailed (all information)
              </label>
            </div>
            <div className="flex items-center space-x-2">
              <Radio
                id="summary"
                name="format"
                value="summary"
                checked={options.format === "summary"}
                onChange={() => setOptions({ ...options, format: "summary" })}
              />
              <label htmlFor="summary" className="text-sm cursor-pointer">
                Summary (concise overview)
              </label>
            </div>
          </div>
        </div>
      </div>
    </Modal>
  );
}
