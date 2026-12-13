import type { ButtonHTMLAttributes } from "react";
import { cn } from "@/lib/ui/cn";

type IconButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: "outline" | "ghost";
};

export function IconButton({
  className,
  type = "button",
  variant = "outline",
  ...props
}: IconButtonProps) {
  return (
    <button
      type={type}
      className={cn(
        "inline-grid h-9 w-9 place-items-center rounded-md text-muted transition hover:text-ink disabled:cursor-not-allowed disabled:opacity-50",
        variant === "outline" ? "border border-line" : "border border-transparent",
        className,
      )}
      {...props}
    />
  );
}
