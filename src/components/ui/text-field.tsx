import type { InputHTMLAttributes } from "react";
import { cn } from "@/lib/ui/cn";

type TextFieldProps = InputHTMLAttributes<HTMLInputElement> & {
  label?: string;
};

export function TextField({ label, id, className, ...props }: TextFieldProps) {
  return (
    <label className="flex flex-col gap-1.5 text-sm" htmlFor={id}>
      {label ? <span className="font-medium text-ink">{label}</span> : null}
      <input
        id={id}
        className={cn("h-11 bg-bg placeholder:text-faint", className)}
        {...props}
      />
    </label>
  );
}
