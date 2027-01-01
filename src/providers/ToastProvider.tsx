"use client";

import { createContext, useCallback, useContext, useState, type ReactNode } from "react";
import { AlertTriangle, CheckCircle2, Info, Trash2 } from "lucide-react";
import { cn } from "@/lib/ui/cn";

export type ToastTone = "mint" | "cyan" | "amber" | "rose";

type ToastItem = {
  id: string;
  message: string;
  tone: ToastTone;
};

type ToastContextValue = {
  toast: (message: string, tone?: ToastTone) => void;
};

const ToastContext = createContext<ToastContextValue | null>(null);

export function ToastProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<ToastItem[]>([]);

  const toast = useCallback((message: string, tone: ToastTone = "mint") => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    setItems((prev) => [...prev.slice(-3), { id, message, tone }]);
    setTimeout(() => {
      setItems((prev) => prev.filter((item) => item.id !== id));
    }, 2800);
  }, []);

  return (
    <ToastContext.Provider value={{ toast }}>
      {children}
      <div
        aria-live="polite"
        className="pointer-events-none fixed bottom-20 right-4 z-[70] flex flex-col items-end gap-2 lg:bottom-4"
      >
        {items.map((item) => {
          const Icon =
            item.tone === "rose"
              ? Trash2
              : item.tone === "amber"
                ? AlertTriangle
                : item.tone === "cyan"
                  ? Info
                  : CheckCircle2;
          return (
            <div
              key={item.id}
              className="pointer-events-auto flex h-11 items-center gap-2.5 rounded-lg border border-line bg-surface pl-3 pr-4 text-sm text-ink shadow-xl shadow-black/30"
            >
              <Icon
                className={cn(
                  "h-4 w-4 shrink-0",
                  item.tone === "mint" && "text-mint",
                  item.tone === "cyan" && "text-cyan",
                  item.tone === "amber" && "text-amber",
                  item.tone === "rose" && "text-rose",
                )}
              />
              <span>{item.message}</span>
            </div>
          );
        })}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast() {
  const ctx = useContext(ToastContext);
  if (!ctx) {
    return {
      toast: () => {},
    };
  }
  return ctx;
}
