"use client";

import { useEffect, useId, useRef, type ReactNode } from "react";
import { X } from "lucide-react";
import { cn } from "@/lib/ui/cn";
import { IconButton } from "@/components/ui/icon-button";

type ModalProps = {
  open: boolean;
  title: string;
  closeLabel: string;
  onClose: () => void;
  children: ReactNode;
  placement?: "center" | "sheet";
};

export function Modal({
  open,
  title,
  closeLabel,
  onClose,
  children,
  placement = "center",
}: ModalProps) {
  const titleId = useId();
  const dialogRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) {
      return;
    }

    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        onClose();
      }
    };

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    document.addEventListener("keydown", onKey);
    dialogRef.current?.focus();

    return () => {
      document.body.style.overflow = previousOverflow;
      document.removeEventListener("keydown", onKey);
    };
  }, [open, onClose]);

  if (!open) {
    return null;
  }

  const sheet = placement === "sheet";

  return (
    <div className="fixed inset-0 z-50">
      <div className="absolute inset-0 bg-black/50" onClick={onClose} />
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
        className={cn(
          "absolute bg-surface outline-none",
          sheet
            ? "inset-x-0 bottom-0 mx-auto w-full max-w-md rounded-t-[22px] border-t border-line pb-[max(env(safe-area-inset-bottom),12px)]"
            : "top-1/2 left-1/2 w-[min(100%-2rem,28rem)] -translate-x-1/2 -translate-y-1/2 rounded-xl border border-line p-5",
        )}
        onClick={(event) => event.stopPropagation()}
      >
        {sheet ? (
          <div className="pt-2.5">
            <div className="mx-auto h-[5px] w-9 rounded-full bg-line" />
          </div>
        ) : null}
        <div
          className={cn(
            "flex items-center justify-between gap-3",
            sheet ? "px-4 pt-3 pb-2" : "mb-4",
          )}
        >
          <h2 id={titleId} className="text-[17px] font-semibold tracking-tight">
            {title}
          </h2>
          <IconButton variant="ghost" aria-label={closeLabel} onClick={onClose} className="bg-raised">
            <X className="h-4 w-4" />
          </IconButton>
        </div>
        {children}
      </div>
    </div>
  );
}
