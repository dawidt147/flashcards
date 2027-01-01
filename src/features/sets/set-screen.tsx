"use client";

import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Check, Copy, Keyboard, Pencil, Play, Search, Trash2, Volume2 } from "lucide-react";
import { useTranslations } from "next-intl";
import type { Id } from "@/root/convex/_generated/dataModel";
import { EmptyState } from "@/components/ui/empty-state";
import { CardDetailsDrawer, type DrawerCardItem } from "@/components/modals/card-details-drawer";
import { SetCoverArt } from "@/features/editor/cover-picker";
import { deleteSet } from "@/lib/actions/library";
import { speak } from "@/lib/actions/speach";
import { sanitizeRichText, stripRichText } from "@/lib/richtext/sanitize";
import type { Language } from "@/types/interfaces";

export type SetCard = {
  id: string;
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

function normalize(value: string) {
  return value.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
}

export function SetScreen({
  courseId,
  title,
  description,
  tags = [],
  coverPreset,
  coverImageUrl,
  folderTitle,
  termLanguage,
  definitionLanguage,
  studyHref,
  practiceHref,
  editHref,
  cards,
}: {
  courseId: Id<"courses">;
  title: string;
  description: string;
  tags?: string[];
  coverPreset?: string;
  coverImageUrl?: string;
  folderTitle: string | null;
  termLanguage?: Language;
  definitionLanguage?: Language;
  studyHref: string;
  practiceHref: string;
  editHref: string;
  cards: SetCard[];
}) {
  const t = useTranslations("SetPage");
  const languages = useTranslations("Common");
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [copied, setCopied] = useState(false);
  const [deleting, startDelete] = useTransition();
  const [selectedCard, setSelectedCard] = useState<DrawerCardItem | null>(null);
  const needle = normalize(query.trim());
  const visible = useMemo(
    () =>
      cards.filter((card) => {
        if (!needle) {
          return true;
        }
        return normalize(`${card.term} ${card.definition}`).includes(needle);
      }),
    [cards, needle],
  );
  const pair =
    termLanguage && definitionLanguage
      ? `${languages(`language.${termLanguage}`)} → ${languages(`language.${definitionLanguage}`)}`
      : null;

  function speakTerm(card: SetCard) {
    if (!card.term) {
      return;
    }
    try {
      speak(card.term, card.termLanguage ?? "english");
    } catch {
      // Speech is optional.
    }
  }

  async function copyExport() {
    if (cards.length === 0) return;
    const hasExamples = cards.some(
      (card) => Boolean(card.termExample?.trim()) || Boolean(card.definitionExample?.trim()),
    );
    const clean = (v?: string) => (v ?? "").replace(/\s+/g, " ").trim();
    const tsv = cards
      .map((card) =>
        hasExamples
          ? `${clean(card.term)}\t${clean(card.termExample)}\t${clean(card.definition)}\t${clean(card.definitionExample)}`
          : `${clean(card.term)}\t${clean(card.definition)}`,
      )
      .join("\n");
    try {
      await navigator.clipboard.writeText(tsv);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard may be blocked in non-HTTPS contexts.
    }
  }

  return (
    <div>
      <section className="overflow-hidden rounded-xl border border-line bg-surface">
        {coverPreset || coverImageUrl ? (
          <div className="h-28 border-b border-line sm:h-36">
            <SetCoverArt preset={coverPreset ?? "grid"} imageUrl={coverImageUrl} />
          </div>
        ) : null}
        <div className="p-6 sm:p-7">
        <div className="flex flex-wrap items-center gap-2 font-mono text-[11px]">
          {folderTitle ? (
            <span className="inline-flex items-center gap-1.5 rounded border border-mint/30 bg-mint/10 px-2 py-0.5 text-mint">
              <span className="h-1.5 w-1.5 rounded-sm bg-mint" />
              {folderTitle}
            </span>
          ) : null}
          {pair ? <span className="rounded border border-line px-2 py-0.5 text-muted">{pair}</span> : null}
          {tags.map((tag) => (
            <span
              key={tag}
              className="rounded-full bg-raised px-2 py-0.5 font-mono text-[10px] text-faint"
            >
              #{tag}
            </span>
          ))}
        </div>
        <div className="mt-4 flex flex-col gap-5 xl:flex-row xl:items-end xl:justify-between">
          <div className="min-w-0 max-w-2xl">
            <h1 className="text-3xl font-semibold tracking-tight">{title}</h1>
            {stripRichText(description) ? (
              <div
                className="rte mt-2 text-[15px] leading-relaxed text-muted [&_b]:text-ink [&_code]:rounded [&_code]:bg-raised [&_code]:px-1.5 [&_code]:font-mono [&_code]:text-[0.85em] [&_code]:text-cyan [&_strong]:text-ink [&_ul]:list-disc [&_ul]:pl-5"
                dangerouslySetInnerHTML={{ __html: sanitizeRichText(description) }}
              />
            ) : null}
          </div>
          <div className="flex flex-wrap gap-2">
            <a
              href={studyHref}
              className="inline-flex h-10 items-center gap-2 rounded-lg bg-cyan px-4 text-sm font-semibold text-onaccent"
            >
              <Play className="h-3.5 w-3.5" />
              {t("study")}
              <span className="font-mono text-[11px] font-medium opacity-80">
                {t("terms", { count: cards.length })}
              </span>
            </a>
            <a
              href={practiceHref}
              className="inline-flex h-10 items-center gap-2 rounded-lg border border-line px-3.5 text-sm font-medium hover:bg-raised"
            >
              <Keyboard className="h-3.5 w-3.5" />
              {t("practice")}
            </a>
            <a
              href={editHref}
              className="inline-flex h-10 items-center rounded-lg border border-line px-3.5 text-sm font-medium hover:bg-raised"
            >
              {t("edit")}
            </a>
            {cards.length > 0 ? (
              <button
                type="button"
                onClick={copyExport}
                className="inline-flex h-10 items-center gap-1.5 rounded-lg border border-line px-3.5 text-sm font-medium hover:bg-raised"
              >
                {copied ? <Check className="h-3.5 w-3.5 text-mint" /> : <Copy className="h-3.5 w-3.5" />}
                {copied ? t("exported") : t("export")}
              </button>
            ) : null}
            <button
              type="button"
              disabled={deleting}
              onClick={() => {
                if (!window.confirm(t("confirmDelete", { title }))) {
                  return;
                }
                startDelete(async () => {
                  const res = await deleteSet(courseId);
                  if (res.ok) {
                    router.push("/dashboard/library");
                    router.refresh();
                  }
                });
              }}
              className="inline-flex h-10 items-center gap-1.5 rounded-lg border border-line px-3.5 text-sm font-medium text-muted hover:border-rose/40 hover:bg-rose/10 hover:text-rose disabled:opacity-50"
            >
              <Trash2 className="h-3.5 w-3.5" />
              {deleting ? t("deleting") : t("delete")}
            </button>
          </div>
        </div>
        <p className="mt-6 border-t border-line pt-4 font-mono text-[11px] text-faint">
          <span className="text-muted">{cards.length}</span> {t("items")}
        </p>
        </div>
      </section>

      {cards.length === 0 ? (
        <div className="mt-6">
          <EmptyState
            title={t("emptyTitle")}
            body={t("emptyBody")}
            action={
              <a
                href={editHref}
                className="inline-flex h-9 items-center rounded-md bg-cyan px-3 text-sm font-medium text-onaccent"
              >
                {t("edit")}
              </a>
            }
          />
        </div>
      ) : (
        <section className="mt-6 overflow-hidden rounded-xl border border-line bg-surface">
          <div className="border-b border-line p-4">
            <label className="relative block">
              <Search className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-faint" />
              <input
                type="search"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder={t("filterPlaceholder")}
                aria-label={t("filterLabel")}
                className="!pl-9"
              />
            </label>
          </div>
          {visible.length === 0 ? (
            <p className="px-5 py-10 text-center text-sm text-muted">{t("noMatches", { query: query.trim() })}</p>
          ) : (
            <>
              <div className="hidden grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)_4.5rem] gap-3 border-b border-line px-5 py-2.5 font-mono text-[10px] tracking-wider text-faint uppercase sm:grid">
                <span>{t("term")}</span>
                <span>{t("definition")}</span>
              </div>
              <ul className="divide-y divide-line">
                {visible.map((card, idx) => (
                  <li
                    key={card.id}
                    id={card.id}
                    onClick={() => setSelectedCard({ ...card, index: idx })}
                    className="grid cursor-pointer gap-2 px-5 py-4 transition-colors hover:bg-raised/40 sm:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)_4.5rem] sm:items-center sm:gap-3"
                  >
                    <div className="flex min-w-0 items-center gap-3">
                      {card.imageUrl ? (
                        <img
                          src={card.imageUrl}
                          alt={card.imageAlt ?? stripRichText(card.term)}
                          className="h-10 w-10 shrink-0 rounded-md border border-line object-cover"
                        />
                      ) : null}
                      <div className="min-w-0">
                        <p
                          className="font-medium tracking-tight [&_code]:rounded [&_code]:bg-raised [&_code]:px-1 [&_code]:font-mono [&_code]:text-[0.85em] [&_code]:text-cyan"
                          dangerouslySetInnerHTML={{ __html: sanitizeRichText(card.term) }}
                        />
                        {card.termExample ? (
                          <p className="mt-1 text-xs italic text-muted">{card.termExample}</p>
                        ) : null}
                      </div>
                    </div>
                    <div className="min-w-0">
                      <p
                        className="text-sm text-muted [&_b]:text-ink [&_code]:rounded [&_code]:bg-raised [&_code]:px-1 [&_code]:font-mono [&_code]:text-[0.85em] [&_code]:text-cyan [&_strong]:text-ink"
                        dangerouslySetInnerHTML={{ __html: sanitizeRichText(card.definition) }}
                      />
                      {card.definitionExample ? (
                        <p className="mt-1 text-xs italic text-faint">{card.definitionExample}</p>
                      ) : null}
                    </div>
                    <div
                      className="flex items-center gap-1 sm:justify-end"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <button
                        type="button"
                        aria-label={t("speak")}
                        onClick={() => speakTerm(card)}
                        className="inline-grid h-8 w-8 place-items-center rounded-md border border-line text-muted hover:text-ink"
                      >
                        <Volume2 className="h-3.5 w-3.5" />
                      </button>
                      <a
                        href={`${editHref}?card=${card.id}`}
                        aria-label={t("editCard")}
                        className="inline-grid h-8 w-8 place-items-center rounded-md border border-line text-muted hover:text-ink"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </a>
                    </div>
                  </li>
                ))}
              </ul>
              <p className="border-t border-line px-5 py-3 font-mono text-[11px] text-faint">
                {t("showing", { shown: visible.length, total: cards.length })}
              </p>
            </>
          )}
        </section>
      )}

      <CardDetailsDrawer
        card={selectedCard}
        editHref={editHref}
        onSpeak={
          selectedCard
            ? () => {
                const plain = stripRichText(selectedCard.term);
                if (plain) speakTerm({ ...selectedCard, term: plain });
              }
            : undefined
        }
        onClose={() => setSelectedCard(null)}
      />
    </div>
  );
}
