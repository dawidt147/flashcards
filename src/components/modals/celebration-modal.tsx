"use client";

import { useEffect, useId } from "react";
import { Flame, Share2, X } from "lucide-react";
import { useToast } from "@/providers/ToastProvider";

type CelebrationModalProps = {
  open: boolean;
  eyebrow?: string;
  title: string;
  subtitle: string;
  itemsCount: number;
  durationLabel: string;
  recallPercent: number;
  onClose: () => void;
};

export function CelebrationModal({
  open,
  eyebrow = "session complete",
  title,
  subtitle,
  itemsCount,
  durationLabel,
  recallPercent,
  onClose,
}: CelebrationModalProps) {
  const titleId = useId();
  const { toast } = useToast();

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  if (!open) return null;

  async function handleShare() {
    const summary = `Kernel study session: ${itemsCount} cards · ${durationLabel} · ${recallPercent}% recall`;
    try {
      await navigator.clipboard.writeText(summary);
      toast("Session summary copied", "mint");
    } catch {
      toast("Could not copy summary", "amber");
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-[2px]"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className="relative w-full max-w-[420px] rounded-2xl border border-line bg-surface px-6 pb-6 pt-8 text-center shadow-2xl shadow-black/40"
      >
        <button
          type="button"
          onClick={onClose}
          aria-label="Close"
          className="absolute right-3 top-3 grid h-8 w-8 place-items-center rounded-md text-faint hover:bg-raised hover:text-ink"
        >
          <X className="h-4 w-4" />
        </button>

        <div className="mx-auto grid h-20 w-20 place-items-center rounded-full border-2 border-amber/50 bg-amber/10">
          <Flame className="h-9 w-9 text-amber" />
        </div>
        <p className="mt-5 font-mono text-[11px] uppercase tracking-wider text-amber">{eyebrow}</p>
        <h2 id={titleId} className="mt-1.5 text-2xl font-semibold tracking-tight text-ink">
          {title}
        </h2>
        <p className="mt-2 text-sm text-muted">{subtitle}</p>

        <div className="mt-5 grid grid-cols-3 divide-x divide-line rounded-lg border border-line font-mono">
          <div className="py-2.5">
            <div className="text-[10px] uppercase text-faint">items</div>
            <div className="font-semibold text-ink">{itemsCount}</div>
          </div>
          <div className="py-2.5">
            <div className="text-[10px] uppercase text-faint">time</div>
            <div className="font-semibold text-ink">{durationLabel}</div>
          </div>
          <div className="py-2.5">
            <div className="text-[10px] uppercase text-faint">recall</div>
            <div className="font-semibold text-ink">{recallPercent}%</div>
          </div>
        </div>

        <div className="mt-5 grid gap-2">
          <button
            type="button"
            onClick={onClose}
            className="h-10 w-full rounded-lg bg-cyan text-sm font-semibold text-onaccent hover:brightness-110"
          >
            Keep going
          </button>
          <button
            type="button"
            onClick={() => void handleShare()}
            className="inline-flex h-10 w-full items-center justify-center gap-2 rounded-lg border border-line text-sm font-medium text-ink hover:bg-raised"
          >
            <Share2 className="h-3.5 w-3.5" />
            Share
          </button>
        </div>
      </div>
    </div>
  );
}
