import type { ButtonHTMLAttributes, ReactNode } from "react";
import { cn } from "@/lib/ui/cn";

type ListRowProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  icon?: ReactNode;
  meta?: ReactNode;
};

export function ListRow({
  icon,
  meta,
  children,
  className,
  type = "button",
  ...props
}: ListRowProps) {
  return (
    <button
      type={type}
      className={cn(
        "flex min-h-[52px] w-full items-center gap-3 px-4 text-left text-[15px] text-ink transition hover:bg-raised/70",
        className,
      )}
      {...props}
    >
      {icon ? <span className="grid w-5 shrink-0 place-items-center text-cyan">{icon}</span> : null}
      <span className="min-w-0 flex-1 truncate">{children}</span>
      {meta}
    </button>
  );
}
