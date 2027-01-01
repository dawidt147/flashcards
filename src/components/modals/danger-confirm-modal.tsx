"use client";

import { useEffect, useId, useState } from "react";
import { Trash2, X } from "lucide-react";

type DangerConfirmModalProps = {
  open: boolean;
  title: string;
  body: string;
  confirmText: string;
  confirmLabel?: string;
  cancelLabel?: string;
  pending?: boolean;
  onConfirm: () => void | Promise<void>;
  onClose: () => void;
};

export function DangerConfirmModal({
  open,
  title,
  body,
  confirmText,
  confirmLabel = "Delete",
  cancelLabel = "Cancel",
  pending = false,
  onConfirm,
  onClose,
}: DangerConfirmModalProps) {
  const titleId = useId();
  const [typed, setTyped] = useState("");

  useEffect(() => {
    if (!open) return;
    setTyped("");
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !pending) onClose();
    };
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = prev;
      window.removeEventListener("keydown", onKey);
    };
  }, [open, onClose, pending]);

  if (!open) return null;

  const unlocked = typed.trim() === confirmText.trim();

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-[2px]"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget && !pending) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className="w-full max-w-[420px] rounded-2xl border border-line bg-surface shadow-2xl shadow-black/40"
      >
        <div className="flex items-start gap-3 px-6 pt-6">
          <span className="grid h-10 w-10 shrink-0 place-items-center rounded-lg bg-rose/10 text-rose">
            <Trash2 className="h-5 w-5" />
          </span>
          <div className="min-w-0 flex-1 pt-0.5">
            <h2 id={titleId} className="text-lg font-semibold leading-tight tracking-tight text-ink">
              {title}
            </h2>
          </div>
          <button
            type="button"
            disabled={pending}
            onClick={onClose}
            aria-label="Close"
            className="grid h-8 w-8 shrink-0 place-items-center rounded-md text-faint hover:bg-raised hover:text-ink disabled:opacity-40"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <p className="px-6 pt-3 text-sm leading-relaxed text-muted">{body}</p>

        <label className="block px-6 pt-4">
          <span className="font-mono text-[11px] text-faint">
            type <span className="text-ink">{confirmText}</span> to confirm
          </span>
          <input
            type="text"
            autoFocus
            autoComplete="off"
            value={typed}
            onChange={(e) => setTyped(e.target.value)}
            className="mt-1.5 h-10 w-full rounded-md border border-line bg-bg px-3 font-mono text-sm text-ink focus:border-rose/60 focus:outline-none focus:ring-2 focus:ring-rose/20"
          />
        </label>

        <div className="mt-6 flex flex-wrap items-center justify-end gap-2 rounded-b-2xl border-t border-line bg-bg/40 px-6 py-4">
          <button
            type="button"
            disabled={pending}
            onClick={onClose}
            className="h-10 rounded-lg border border-line px-4 text-sm font-medium text-ink hover:bg-raised disabled:opacity-40"
          >
            {cancelLabel}
          </button>
          <button
            type="button"
            disabled={!unlocked || pending}
            onClick={() => void onConfirm()}
            className="h-10 rounded-lg bg-rose px-4 text-sm font-semibold text-white hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-40"
          >
            {pending ? "Deleting…" : confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
