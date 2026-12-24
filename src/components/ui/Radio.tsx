/**
 * @fileoverview Radio button in the app's own style. The input itself is kept,
 * so labels, the keyboard and screen readers work as usual.
 */

import type { InputHTMLAttributes } from "react";

type RadioProps = Omit<
  InputHTMLAttributes<HTMLInputElement>,
  "type" | "className"
>;

export default function Radio(props: RadioProps) {
  return (
    <span className="relative inline-flex shrink-0 w-4 h-4">
      <input
        type="radio"
        className="peer appearance-none w-full h-full rounded-full border border-border bg-background checked:!border-primary transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed focus-ring"
        {...props}
      />
      <span className="absolute inset-0 m-auto w-2 h-2 rounded-full bg-primary opacity-0 peer-checked:opacity-100 pointer-events-none" />
    </span>
  );
}
