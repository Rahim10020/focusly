/**
 * @fileoverview Checkbox in the app's own style. The input itself is kept, so
 * labels, the keyboard and screen readers work as usual.
 */

import type { InputHTMLAttributes } from "react";
import { CheckIcon } from "@/components/shared/icons";

interface CheckboxProps extends Omit<
  InputHTMLAttributes<HTMLInputElement>,
  "type" | "size" | "className"
> {
  size?: "xs" | "sm" | "md";
}

const SIZES = {
  xs: { box: "w-3.5 h-3.5", icon: 10 },
  sm: { box: "w-4 h-4", icon: 12 },
  md: { box: "w-5 h-5", icon: 14 },
};

export default function Checkbox({ size = "sm", ...props }: CheckboxProps) {
  const { box, icon } = SIZES[size];

  return (
    <span className={`relative inline-flex shrink-0 ${box}`}>
      <input
        type="checkbox"
        className="peer appearance-none w-full h-full rounded border border-border bg-background checked:bg-primary checked:!border-primary transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed focus-ring"
        {...props}
      />
      <CheckIcon
        size={icon}
        strokeWidth={3}
        aria-hidden="true"
        className="absolute inset-0 m-auto text-white opacity-0 peer-checked:opacity-100 pointer-events-none"
      />
    </span>
  );
}
