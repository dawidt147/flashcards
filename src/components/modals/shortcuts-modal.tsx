"use client";

import { useEffect, useId } from "react";
import { Keyboard, X } from "lucide-react";

type ShortcutsModalProps = {
  open: boolean;
  onClose: () => void;
};

const GROUPS = [
  {
    name: "Review",
    rows: [
      ["Reveal answer", "space"],
      ["Rate again → easy", "1–4"],
      ["Play audio", "P"],
      ["Flip direction", "D"],
    ],
  },
  {
    name: "Navigate",
    rows: [
      ["Command palette", "⌘K"],
      ["Dashboard", "G D"],
      ["Library", "G L"],
      ["Close dialog", "esc"],
    ],
  },
  {
    name: "Edit",
    rows: [
      ["Add flashcard", "N"],
      ["Add card / submit", "⌘↵"],
      ["Bold / italic", "⌘B ⌘I"],
      ["Paste image", "⌘V"],
    ],
  },
];

export function ShortcutsModal({ open, onClose }: ShortcutsModalProps) {
  const titleId = useId();

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = prev;
      window.removeEventListener("keydown", onKey);
    };
  }, [open, onClose]);

  if (!open) return null;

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
        className="w-full max-w-[540px] rounded-2xl border border-line bg-surface shadow-2xl shadow-black/40"
      >
        <div className="flex items-start gap-3 px-6 pt-6">
          <span className="grid h-10 w-10 shrink-0 place-items-center rounded-lg bg-violet/10 text-violet">
            <Keyboard className="h-5 w-5" />
          </span>
          <div className="min-w-0 flex-1 pt-0.5">
            <h2 id={titleId} className="text-lg font-semibold leading-tight tracking-tight text-ink">
              Keyboard shortcuts
            </h2>
            <p className="mt-1 text-sm text-muted">Press ? anywhere to open this.</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="grid h-8 w-8 shrink-0 place-items-center rounded-md text-faint hover:bg-raised hover:text-ink"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="grid gap-x-8 gap-y-5 px-6 pt-5 text-sm sm:grid-cols-2">
          {GROUPS.map((group) => (
            <div key={group.name}>
              <div className="mb-2 font-mono text-[10px] uppercase tracking-wider text-faint">
                {group.name}
              </div>
              <ul className="space-y-2">
                {group.rows.map(([label, keys]) => (
                  <li key={label} className="flex items-center justify-between gap-3">
                    <span className="text-muted">{label}</span>
                    <kbd className="rounded border border-line bg-bg px-1.5 py-0.5 font-mono text-[11px] text-ink">
                      {keys}
                    </kbd>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>

        <div className="mt-6 flex justify-end rounded-b-2xl border-t border-line bg-bg/40 px-6 py-4">
          <button
            type="button"
            onClick={onClose}
            className="h-10 rounded-lg border border-line px-4 text-sm font-medium text-ink hover:bg-raised"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
}
