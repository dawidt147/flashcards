import { cn } from "@/lib/ui/cn";

export function KernelMark({ className }: { className?: string }) {
  return (
    <div
      className={cn(
        "grid h-8 w-8 place-items-center rounded-lg border border-cyan/40 bg-cyan/10",
        className,
      )}
      aria-hidden="true"
    >
      <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" strokeWidth="1.6">
        <circle cx="6" cy="6" r="2.2" stroke="rgb(var(--cyan))" />
        <circle cx="18" cy="8" r="2.2" stroke="rgb(var(--violet))" />
        <circle cx="10" cy="18" r="2.2" stroke="rgb(var(--mint))" />
        <path d="M8 7l8 1M7 8l2.5 8M16.5 10l-5 6.5" stroke="rgb(var(--muted))" />
      </svg>
    </div>
  );
}
