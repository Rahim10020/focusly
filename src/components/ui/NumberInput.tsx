/**
 * @fileoverview Whole number field with minus and plus buttons in the app's own style.
 */

"use client";

import { useState } from "react";
import { AddPlusIcon, RemoveMinusIcon } from "@/components/shared/icons";
import Input from "./Input";

interface NumberInputProps {
  id?: string;
  label?: string;
  value: number | string;
  /** Called with a number inside the limits, or "" when `clearable` */
  onChange: (value: string) => void;
  min?: number;
  max?: number;
  /** Let the field be left empty; otherwise its last value comes back */
  clearable?: boolean;
  placeholder?: string;
  className?: string;
  "aria-label"?: string;
}

export default function NumberInput({
  id,
  label,
  value,
  onChange,
  min = 0,
  max = Number.MAX_SAFE_INTEGER,
  clearable = false,
  placeholder,
  className = "",
  "aria-label": ariaLabel,
}: NumberInputProps) {
  // What is being typed, until the field is left: "1" on the way to "15"
  const [draft, setDraft] = useState<string | null>(null);
  const text = draft ?? String(value);
  const current = text === "" ? null : Number(text);

  const clamp = (next: number) => Math.min(max, Math.max(min, next));

  const handleType = (typed: string) => {
    const digits = typed.replace(/\D/g, "");
    setDraft(digits);
    if (digits !== "" && Number(digits) === clamp(Number(digits))) {
      onChange(String(Number(digits)));
    }
  };

  const handleBlur = () => {
    if (draft === null) return;
    if (draft !== "") onChange(String(clamp(Number(draft))));
    else if (clearable) onChange("");
    setDraft(null);
  };

  const step = (by: number) => {
    setDraft(null);
    onChange(String(clamp((current ?? Number(value)) + by)));
  };

  const name = ariaLabel ?? label;
  const buttonClasses =
    "w-7 h-7 flex items-center justify-center rounded-lg text-muted-foreground hover:text-foreground hover:bg-accent transition-all cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed";

  return (
    <div className="relative w-full">
      <Input
        id={id}
        label={label}
        type="text"
        inputMode="numeric"
        role="spinbutton"
        aria-label={name}
        aria-valuenow={current ?? undefined}
        aria-valuemin={min}
        aria-valuemax={max === Number.MAX_SAFE_INTEGER ? undefined : max}
        placeholder={placeholder}
        value={text}
        onChange={(event) => handleType(event.target.value)}
        onBlur={handleBlur}
        onKeyDown={(event) => {
          if (event.key !== "ArrowUp" && event.key !== "ArrowDown") return;
          event.preventDefault();
          step(event.key === "ArrowUp" ? 1 : -1);
        }}
        className={`pr-17 ${className}`}
      />
      {/* The arrow keys already do this from the field, so Tab skips them */}
      <div className="absolute right-1 bottom-1 flex">
        <button
          type="button"
          tabIndex={-1}
          aria-label={`Decrease ${name ?? "value"}`}
          disabled={current !== null && current <= min}
          onClick={() => step(-1)}
          className={buttonClasses}
        >
          <RemoveMinusIcon size={16} />
        </button>
        <button
          type="button"
          tabIndex={-1}
          aria-label={`Increase ${name ?? "value"}`}
          disabled={current !== null && current >= max}
          onClick={() => step(1)}
          className={buttonClasses}
        >
          <AddPlusIcon size={16} />
        </button>
      </div>
    </div>
  );
}
