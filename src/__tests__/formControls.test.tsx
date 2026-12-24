import { useState } from "react";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import Checkbox from "@/components/ui/Checkbox";
import DatePicker from "@/components/ui/DatePicker";
import NumberInput from "@/components/ui/NumberInput";
import Select from "@/components/ui/Select";
import TimePicker from "@/components/ui/TimePicker";
import Modal from "@/components/shared/Modal";
import { DateTimeService } from "@/lib/domain/services/DateTimeService";

type FieldProps = { value: string; onChange: (value: string) => void };

function renderField(
  initial: string,
  field: (props: FieldProps) => React.ReactNode,
) {
  const onChange = vi.fn();
  function Host() {
    const [value, setValue] = useState(initial);
    return field({
      value,
      onChange: (next) => {
        onChange(next);
        setValue(next);
      },
    });
  }
  render(<Host />);
  return onChange;
}

describe("DatePicker", () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date(2026, 11, 24, 23, 30));
  });
  afterEach(() => vi.useRealTimers());

  const open = (initial: string, min?: string) => {
    const onChange = renderField(initial, (props) => (
      <DatePicker aria-label="Start date" min={min} {...props} />
    ));
    fireEvent.click(screen.getByRole("button", { name: /Start date/ }));
    return onChange;
  };

  it("returns the clicked day, then closes and gives the focus back", () => {
    const onChange = open("2026-12-24");
    fireEvent.click(
      screen.getByRole("button", { name: "Thursday, December 31, 2026" }),
    );
    expect(onChange).toHaveBeenCalledWith("2026-12-31");
    expect(screen.queryByRole("dialog")).toBeNull();
    const field = screen.getByRole("button", {
      name: "Start date: Dec 31, 2026",
    });
    expect(field).toHaveFocus();
  });

  it("goes to another month and year", () => {
    const onChange = open("2026-12-24");
    fireEvent.click(screen.getByRole("button", { name: "Next month" }));
    expect(screen.getByText("January 2027")).toBeInTheDocument();
    fireEvent.click(
      screen.getByRole("button", { name: "Friday, January 1, 2027" }),
    );
    expect(onChange).toHaveBeenCalledWith("2027-01-01");
  });

  it("refuses days before the minimum", () => {
    const onChange = open("", "2026-12-24");
    fireEvent.click(
      screen.getByRole("button", { name: "Wednesday, December 23, 2026" }),
    );
    expect(onChange).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Today" }));
    expect(onChange).toHaveBeenCalledWith("2026-12-24");
  });

  it("can be cleared", () => {
    const onChange = open("2026-12-24");
    fireEvent.click(screen.getByRole("button", { name: "Clear" }));
    expect(onChange).toHaveBeenCalledWith("");
    expect(screen.getByText("Select a date")).toBeInTheDocument();
  });

  it("moves with the arrow keys, over the end of the month", () => {
    open("2026-12-31");
    const day = screen.getByRole("button", {
      name: "Thursday, December 31, 2026",
    });
    expect(day).toHaveFocus();
    fireEvent.keyDown(day, { key: "ArrowRight" });
    expect(
      screen.getByRole("button", { name: "Friday, January 1, 2027" }),
    ).toHaveFocus();
  });
});

describe("TimePicker", () => {
  const open = (initial: string) => {
    const onChange = renderField(initial, (props) => (
      <TimePicker aria-label="Start time" {...props} />
    ));
    fireEvent.click(screen.getByRole("button", { name: /Start time/ }));
    return onChange;
  };
  const pick = (column: string, value: string) =>
    fireEvent.click(
      within(screen.getByRole("group", { name: column })).getByRole("button", {
        name: value,
      }),
    );

  it("takes the hour, then the minutes, and closes", () => {
    const onChange = open("");
    pick("Hours", "14");
    expect(onChange).toHaveBeenLastCalledWith("14:00");
    pick("Minutes", "35");
    expect(onChange).toHaveBeenLastCalledWith("14:35");
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("keeps a typed time when the panel is closed by a click outside", () => {
    const onChange = open("09:00");
    fireEvent.change(screen.getByRole("textbox"), { target: { value: "14:07" } });
    fireEvent.pointerDown(document.body);
    expect(onChange).toHaveBeenLastCalledWith("14:07");
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("ignores a time that does not exist", () => {
    const onChange = open("09:00");
    const input = screen.getByRole("textbox");
    fireEvent.change(input, { target: { value: "27:90" } });
    fireEvent.blur(input);
    expect(onChange).not.toHaveBeenCalled();
    expect(input).toHaveValue("09:00");
  });

  it("reads the times that the database returns", () => {
    renderField("14:30:00", (props) => <TimePicker {...props} />);
    expect(screen.getByText("14:30")).toBeInTheDocument();
  });
});

describe("DateTimeService.parseTimeInput", () => {
  it.each([
    ["9", "09:00"],
    ["905", "09:05"],
    ["1407", "14:07"],
    ["14:07", "14:07"],
    ["14:07:00", "14:07"],
    ["24:00", null],
    ["14:0", null],
    ["", null],
    [undefined, null],
  ])("reads %s as %s", (value, expected) => {
    expect(DateTimeService.parseTimeInput(value)).toBe(expected);
  });
});

describe("Select", () => {
  const options = [
    { value: "daily", label: "Daily" },
    { value: "weekly", label: "Weekly" },
    { value: "monthly", label: "Monthly" },
  ];
  const setup = () =>
    renderField("daily", (props) => (
      <Select aria-label="Repeat" options={options} {...props} />
    ));

  it("picks an option with the mouse", () => {
    const onChange = setup();
    fireEvent.click(screen.getByRole("combobox"));
    fireEvent.click(screen.getByRole("option", { name: "Monthly" }));
    expect(onChange).toHaveBeenCalledWith("monthly");
    expect(screen.queryByRole("listbox")).toBeNull();
    expect(screen.getByRole("combobox")).toHaveTextContent("Monthly");
  });

  it("picks an option with the keyboard", () => {
    const onChange = setup();
    const field = screen.getByRole("combobox");
    fireEvent.keyDown(field, { key: "ArrowDown" });
    fireEvent.keyDown(field, { key: "w" });
    fireEvent.keyDown(field, { key: "Enter" });
    expect(onChange).toHaveBeenCalledWith("weekly");
  });

  it("closes with Escape without closing the modal around it", () => {
    const onClose = vi.fn();
    render(
      <Modal isOpen onClose={onClose}>
        <Select value="daily" options={options} onChange={() => {}} />
      </Modal>,
    );
    fireEvent.click(screen.getByRole("combobox"));
    fireEvent.keyDown(screen.getByRole("combobox"), { key: "Escape" });
    expect(screen.queryByRole("listbox")).toBeNull();
    expect(onClose).not.toHaveBeenCalled();
    fireEvent.keyDown(screen.getByRole("combobox"), { key: "Escape" });
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});

describe("NumberInput", () => {
  const setup = (initial: string, clearable = false) =>
    renderField(initial, (props) => (
      <NumberInput
        aria-label="Work"
        min={1}
        max={120}
        clearable={clearable}
        {...props}
      />
    ));
  const field = () => screen.getByRole("spinbutton");

  it("can be emptied to type another number", () => {
    const onChange = setup("25");
    fireEvent.change(field(), { target: { value: "" } });
    expect(field()).toHaveValue("");
    fireEvent.change(field(), { target: { value: "50" } });
    expect(onChange.mock.calls).toEqual([["50"]]);
  });

  it("brings its last value back when it is left empty", () => {
    const onChange = setup("25");
    fireEvent.change(field(), { target: { value: "" } });
    fireEvent.blur(field());
    expect(field()).toHaveValue("25");
    expect(onChange).not.toHaveBeenCalled();
  });

  it("can stay empty when it is optional", () => {
    const onChange = setup("25", true);
    fireEvent.change(field(), { target: { value: "" } });
    fireEvent.blur(field());
    expect(onChange).toHaveBeenCalledWith("");
  });

  it("stays inside its limits", () => {
    const onChange = setup("119");
    fireEvent.click(screen.getByRole("button", { name: "Increase Work" }));
    expect(onChange).toHaveBeenLastCalledWith("120");
    expect(screen.getByRole("button", { name: "Increase Work" })).toBeDisabled();
    fireEvent.change(field(), { target: { value: "500" } });
    fireEvent.blur(field());
    expect(onChange).toHaveBeenLastCalledWith("120");
  });
});

describe("Checkbox", () => {
  it("answers to a click on its label", () => {
    const onChange = vi.fn();
    render(
      <label>
        Sound
        <Checkbox checked={false} onChange={(e) => onChange(e.target.checked)} />
      </label>,
    );
    fireEvent.click(screen.getByText("Sound"));
    expect(onChange).toHaveBeenCalledWith(true);
  });
});
