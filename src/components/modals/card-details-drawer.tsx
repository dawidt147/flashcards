"use client";

import { useEffect, useId } from "react";
import Link from "next/link";
import { BookOpen, Pencil, Volume2, X } from "lucide-react";
import { sanitizeRichText, stripRichText } from "@/lib/richtext/sanitize";
import type { Language } from "@/types/interfaces";

export type DrawerCardItem = {
  id: string;
  index: number;
  term: string;
  definition: string;
  termExample?: string;
  definitionExample?: string;
  termLanguage?: Language;
  definitionLanguage?: Language;
  imageUrl?: string;
  imageAlt?: string;
  imageCredit?: string;
};

type CardDetailsDrawerProps = {
  card: DrawerCardItem | null;
  editHref: string;
  onSpeak?: () => void;
  onClose: () => void;
};

export function CardDetailsDrawer({
  card,
  editHref,
  onSpeak,
  onClose,
}: CardDetailsDrawerProps) {
  const titleId = useId();

  useEffect(() => {
    if (!card) return;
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
  }, [card, onClose]);

  if (!card) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-black/60 backdrop-blur-[2px]"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className="flex h-full w-[420px] max-w-full flex-col border-l border-line bg-surface shadow-2xl"
      >
        <div className="flex h-14 shrink-0 items-center gap-3 border-b border-line px-5">
          <span className="flex items-center gap-1.5 font-mono text-[10px] tracking-wider text-mint">
            <BookOpen className="h-3.5 w-3.5" />
            FLASHCARD
          </span>
          <span className="font-mono text-[11px] text-faint">
            #{String(card.index + 1).padStart(2, "0")}
          </span>
          <span className="ml-auto" />
          {onSpeak ? (
            <button
              type="button"
              onClick={onSpeak}
              aria-label="Speak term"
              className="grid h-8 w-8 place-items-center rounded-md text-muted hover:bg-raised hover:text-ink"
            >
              <Volume2 className="h-4 w-4" />
            </button>
          ) : null}
          <button
            type="button"
            onClick={onClose}
            aria-label="Close drawer"
            className="grid h-8 w-8 place-items-center rounded-md text-faint hover:bg-raised hover:text-ink"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5">
          {card.imageUrl ? (
            <div className="mb-4 overflow-hidden rounded-xl border border-line bg-bg">
              <img
                src={card.imageUrl}
                alt={card.imageAlt ?? stripRichText(card.term)}
                className="max-h-48 w-full object-cover"
              />
              {card.imageCredit ? (
                <p className="border-t border-line px-3 py-1.5 font-mono text-[10px] text-faint">
                  {card.imageCredit}
                </p>
              ) : null}
            </div>
          ) : null}

          <div className="font-mono text-[10px] uppercase tracking-wider text-faint">
            Front · {card.termLanguage ?? "term"}
          </div>
          <h2
            id={titleId}
            className="rte mt-1 text-2xl font-semibold tracking-tight text-ink [&_code]:rounded [&_code]:bg-raised [&_code]:px-1.5 [&_code]:font-mono [&_code]:text-[0.85em] [&_code]:text-cyan"
            dangerouslySetInnerHTML={{ __html: sanitizeRichText(card.term) }}
          />

          <div className="mt-5 font-mono text-[10px] uppercase tracking-wider text-faint">
            Back · {card.definitionLanguage ?? "definition"}
          </div>
          <div
            className="rte mt-1 text-[15px] leading-relaxed text-muted [&_b]:text-ink [&_code]:rounded [&_code]:bg-raised [&_code]:px-1.5 [&_code]:font-mono [&_code]:text-[0.85em] [&_code]:text-cyan [&_strong]:text-ink"
            dangerouslySetInnerHTML={{ __html: sanitizeRichText(card.definition) }}
          />

          {card.termExample || card.definitionExample ? (
            <div className="mt-5 space-y-2 rounded-lg border border-line bg-bg/50 p-3.5 text-sm">
              <span className="font-mono text-[10px] uppercase text-faint">example</span>
              {card.termExample ? <p className="text-ink">{card.termExample}</p> : null}
              {card.definitionExample ? (
                <p className="text-muted">{card.definitionExample}</p>
              ) : null}
            </div>
          ) : null}
        </div>

        <div className="flex shrink-0 gap-2 border-t border-line p-4">
          <button
            type="button"
            onClick={onClose}
            className="h-10 flex-1 rounded-lg border border-line text-sm font-medium text-ink hover:bg-raised"
          >
            Close
          </button>
          <Link
            href={`${editHref}?card=${encodeURIComponent(card.id)}`}
            onClick={onClose}
            className="inline-flex h-10 flex-1 items-center justify-center gap-2 rounded-lg bg-cyan text-sm font-semibold text-onaccent hover:brightness-110"
          >
            <Pencil className="h-3.5 w-3.5" />
            Edit card
          </Link>
        </div>
      </div>
    </div>
  );
}
