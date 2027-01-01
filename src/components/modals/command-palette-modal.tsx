"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  BookOpen,
  Keyboard,
  Layers,
  NotebookPen,
  Play,
  Plus,
  Search,
  Sparkles,
} from "lucide-react";
import {
  getCommandPaletteData,
  type CommandPaletteItem,
} from "@/lib/actions/command-palette";
import { cn } from "@/lib/ui/cn";

type CommandEntry = {
  id: string;
  group: "Sets" | "Cards" | "Notes" | "Actions";
  title: string;
  meta: string;
  run: () => void;
};

type CommandPaletteModalProps = {
  open: boolean;
  onClose: () => void;
  onAddFlashcard: () => void;
  onOpenShortcuts: () => void;
};

function normalize(value: string) {
  return value
    .replace(/[łŁ]/g, "l")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
}

export function CommandPaletteModal({
  open,
  onClose,
  onAddFlashcard,
  onOpenShortcuts,
}: CommandPaletteModalProps) {
  const router = useRouter();
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [query, setQuery] = useState("");
  const [activeIndex, setActiveIndex] = useState(0);
  const [remoteItems, setRemoteItems] = useState<CommandPaletteItem[]>([]);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    if (!open) return;
    setQuery("");
    setActiveIndex(0);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    setTimeout(() => inputRef.current?.focus(), 20);

    let active = true;
    void getCommandPaletteData().then((data) => {
      if (!active) return;
      setRemoteItems(data);
      setLoaded(true);
    });

    return () => {
      active = false;
      document.body.style.overflow = prev;
    };
  }, [open]);

  const actions = useMemo<CommandEntry[]>(
    () => [
      {
        id: "act-add-card",
        group: "Actions",
        title: "Add flashcard",
        meta: "N",
        run: () => {
          onClose();
          onAddFlashcard();
        },
      },
      {
        id: "act-new-set",
        group: "Actions",
        title: "New flashcard set",
        meta: "Create",
        run: () => {
          onClose();
          router.push("/dashboard/create-set");
        },
      },
      {
        id: "act-new-note",
        group: "Actions",
        title: "New note",
        meta: "Create",
        run: () => {
          onClose();
          router.push("/dashboard/notes/new");
        },
      },
      {
        id: "act-review",
        group: "Actions",
        title: "Start review",
        meta: "Study",
        run: () => {
          onClose();
          router.push("/dashboard/review");
        },
      },
      {
        id: "act-full-search",
        group: "Actions",
        title: "Open full search",
        meta: "Search",
        run: () => {
          onClose();
          router.push(
            query.trim()
              ? `/dashboard/search?q=${encodeURIComponent(query.trim())}`
              : "/dashboard/search",
          );
        },
      },
      {
        id: "act-shortcuts",
        group: "Actions",
        title: "Keyboard shortcuts",
        meta: "?",
        run: () => {
          onClose();
          onOpenShortcuts();
        },
      },
    ],
    [onAddFlashcard, onClose, onOpenShortcuts, query, router],
  );

  const entries = useMemo<CommandEntry[]>(() => {
    const mapped: CommandEntry[] = remoteItems.map((item) => ({
      id: item.id,
      group: item.group,
      title: item.title,
      meta: item.meta,
      run: () => {
        onClose();
        router.push(item.href);
      },
    }));

    const all = [...mapped, ...actions];
    const q = normalize(query.trim());
    if (!q) {
      // Show top sets, notes, and actions when empty
      return [
        ...mapped.filter((i) => i.group === "Sets").slice(0, 4),
        ...mapped.filter((i) => i.group === "Notes").slice(0, 3),
        ...actions,
      ];
    }

    return all
      .filter((item) => normalize(`${item.title} ${item.meta} ${item.group}`).includes(q))
      .slice(0, 24);
  }, [remoteItems, actions, query, onClose, router]);

  useEffect(() => {
    setActiveIndex(0);
  }, [query]);

  if (!open) return null;

  function renderIcon(group: CommandEntry["group"]) {
    if (group === "Sets") return <Layers className="h-3.5 w-3.5 text-mint" />;
    if (group === "Notes") return <NotebookPen className="h-3.5 w-3.5 text-violet" />;
    if (group === "Cards") return <BookOpen className="h-3.5 w-3.5 text-cyan" />;
    return <Sparkles className="h-3.5 w-3.5 text-amber" />;
  }

  let lastGroup = "";

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center bg-black/60 p-4 pt-16 backdrop-blur-[2px] sm:pt-20"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Command palette"
        className="w-full max-w-[540px] overflow-hidden rounded-2xl border border-line bg-surface shadow-2xl shadow-black/40"
      >
        <div className="flex h-14 items-center gap-3 border-b border-line px-4">
          <Search className="h-4 w-4 text-faint" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Escape") {
                e.preventDefault();
                onClose();
              } else if (e.key === "ArrowDown") {
                e.preventDefault();
                setActiveIndex((i) => Math.min(entries.length - 1, i + 1));
              } else if (e.key === "ArrowUp") {
                e.preventDefault();
                setActiveIndex((i) => Math.max(0, i - 1));
              } else if (e.key === "Enter") {
                e.preventDefault();
                entries[activeIndex]?.run();
              }
            }}
            placeholder="Search sets, cards, notes, actions…"
            className="w-auto flex-1 border-0 bg-transparent p-0 text-[15px] text-ink shadow-none outline-none ring-0 placeholder:text-faint focus:border-0 focus:ring-0 focus:outline-none focus-visible:outline-none"
          />
          <kbd className="rounded border border-line bg-bg px-1.5 py-0.5 font-mono text-[11px] text-ink">
            esc
          </kbd>
        </div>

        <div className="max-h-[360px] overflow-y-auto py-1.5" role="listbox">
          {entries.length === 0 ? (
            <p className="px-4 py-10 text-center text-sm text-muted">
              No matches{loaded ? "" : " (loading…)"}.
            </p>
          ) : (
            entries.map((item, idx) => {
              const showGroup = item.group !== lastGroup;
              lastGroup = item.group;
              return (
                <div key={item.id}>
                  {showGroup ? (
                    <div className="px-4 pb-1 pt-2.5 font-mono text-[10px] uppercase tracking-wider text-faint">
                      {item.group}
                    </div>
                  ) : null}
                  <button
                    type="button"
                    role="option"
                    aria-selected={idx === activeIndex}
                    onMouseEnter={() => setActiveIndex(idx)}
                    onClick={() => item.run()}
                    className={cn(
                      "flex w-full items-center gap-3 px-4 py-2 text-left text-sm transition-colors",
                      idx === activeIndex ? "bg-raised text-ink" : "text-ink/90 hover:bg-raised/50",
                    )}
                  >
                    {item.id === "act-add-card" ? (
                      <Plus className="h-3.5 w-3.5 text-cyan" />
                    ) : item.id === "act-review" ? (
                      <Play className="h-3.5 w-3.5 text-cyan" />
                    ) : item.id === "act-shortcuts" ? (
                      <Keyboard className="h-3.5 w-3.5 text-violet" />
                    ) : (
                      renderIcon(item.group)
                    )}
                    <span className="flex-1 truncate">{item.title}</span>
                    <span className="max-w-[160px] truncate font-mono text-[11px] text-faint">
                      {item.meta}
                    </span>
                  </button>
                </div>
              );
            })
          )}
        </div>

        <div className="flex h-10 items-center gap-4 border-t border-line bg-bg/40 px-4 font-mono text-[10px] text-faint">
          <span>↑↓ navigate</span>
          <span>↵ open</span>
          <span className="ml-auto">kernel ⌘K</span>
        </div>
      </div>
    </div>
  );
}
