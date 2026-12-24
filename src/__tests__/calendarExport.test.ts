import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { exportTasksToICS } from "@/lib/utils/calendarIntegration";
import type { Task } from "@/types";

const day = new Date(2026, 11, 24).getTime();
const makeTask = (fields: Partial<Task>): Task => ({
  id: "t1",
  title: "Task",
  completed: false,
  status: "todo",
  createdAt: 0,
  pomodoroCount: 0,
  startDate: day,
  ...fields,
});

let file: Blob | undefined;
const exportEvents = async (tasks: Task[]) => {
  exportTasksToICS(tasks);
  const text = (await file?.text()) ?? "";
  const read = (name: string) => {
    const values = [...text.matchAll(new RegExp(`^${name}:(\\S+)`, "gm"))];
    // Written in UTC, whatever the time zone of the test
    return values.map(([, value]) =>
      new Date(
        value.replace(/(....)(..)(..)T(..)(..)(..)Z/, "$1-$2-$3T$4:$5:$6Z"),
      ).getTime(),
    );
  };
  return { starts: read("DTSTART"), ends: read("DTEND") };
};
const at = (dayOfMonth: number, hours: number, minutes = 0) =>
  new Date(2026, 11, dayOfMonth, hours, minutes).getTime();

describe("Export Calendar (iCal)", () => {
  beforeEach(() => {
    file = undefined;
    vi.spyOn(URL, "createObjectURL").mockImplementation((blob) => {
      file = blob as Blob;
      return "blob:calendar";
    });
  });
  afterEach(() => vi.restoreAllMocks());

  it("ends a slot that passes midnight on the next day", async () => {
    const { starts, ends } = await exportEvents([
      makeTask({ startTime: "22:00", endTime: "01:00" }),
    ]);
    expect(starts).toEqual([at(24, 22)]);
    expect(ends).toEqual([at(25, 1)]);
  });

  it("exports a long duration that passes midnight", async () => {
    const { ends } = await exportEvents([
      makeTask({ startTime: "17:00", estimatedDuration: 480 }),
      makeTask({ startTime: "10:00:00" }),
    ]);
    expect(ends).toEqual([at(25, 1), at(24, 11)]);
  });

  it("leaves out cancelled tasks", async () => {
    const { starts } = await exportEvents([
      makeTask({ status: "cancelled" }),
      makeTask({ startDate: undefined, dueDate: at(26, 23, 59) }),
    ]);
    expect(starts).toEqual([at(26, 9)]);
  });
});
