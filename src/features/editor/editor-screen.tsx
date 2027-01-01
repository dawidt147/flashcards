"use client";

import { useEffect, useState, useTransition, type FormEvent } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useTranslations } from "next-intl";
import {
  AlertTriangle,
  ArrowLeftRight,
  Check,
  FileUp,
  GripVertical,
  Image as ImageIcon,
  Link2,
  Lock,
  Plus,
  RotateCw,
  Trash2,
  X,
} from "lucide-react";
import { DragDropProvider } from "@dnd-kit/react";
import { useSortable } from "@dnd-kit/react/sortable";
import { move } from "@dnd-kit/helpers";
import type { Id } from "@/root/convex/_generated/dataModel";
import { saveFlashcardSet, type EditorSaveError } from "@/lib/actions/editor";
import { deleteSet } from "@/lib/actions/library";
import { ImportModal } from "@/features/editor/import-modal";
import { RichTextEditor } from "@/features/editor/rich-text-editor";
import { CoverPicker, SetCoverArt } from "@/features/editor/cover-picker";
import { CardImageModal, type SelectedCardImage } from "@/features/editor/card-image-modal";
import { ConfirmModal } from "@/components/modals/confirm-modal";
import { DangerConfirmModal } from "@/components/modals/danger-confirm-modal";
import { useToast } from "@/providers/ToastProvider";
import type { ParsedImportCard } from "@/lib/import/parse-cards";
import { sanitizeRichText, stripRichText } from "@/lib/richtext/sanitize";
import { cn } from "@/lib/ui/cn";
import { flattenFolderTree } from "@/lib/folders/tree";
import type { Language } from "@/types/interfaces";

export type EditorFolder = {
  slug: string;
  title: string;
  parentSlug?: string | null;
};

export type EditorCardDraft = {
  id: string;
  term: string;
  definition: string;
  termExample?: string;
  definitionExample?: string;
  imageUrl?: string;
  imageStorageId?: string;
  imageAlt?: string;
  imageCredit?: string;
};

type EditorDraft = {
  title: string;
  description: string;
  visibility: "public" | "private";
  termLanguage: Language;
  definitionLanguage: Language;
  folderSlug: string | null;
  tags: string[];
  coverPreset: string;
  coverImageUrl?: string;
  coverStorageId?: string;
  withExamples: boolean;
  cards: EditorCardDraft[];
};

type EditorScreenProps = {
  mode: "create" | "edit";
  courseId?: string;
  permalink?: string;
  title: string;
  description: string;
  visibility: "public" | "private";
  termLanguage: Language;
  definitionLanguage: Language;
  folderSlug: string | null;
  tags?: string[];
  coverPreset?: string;
  coverImageUrl?: string;
  coverStorageId?: string;
  folders: EditorFolder[];
  cards: EditorCardDraft[];
};

const languages: Language[] = ["english", "polish"];
const DRAFT_STORAGE_KEY = "kernel-draft-set-v1";

function blankCard(): EditorCardDraft {
  return {
    id: crypto.randomUUID(),
    term: "",
    definition: "",
    termExample: "",
    definitionExample: "",
  };
}

function draftFrom(props: EditorScreenProps): EditorDraft {
  const withExamples = props.cards.some(
    (card) => Boolean(card.termExample?.trim()) || Boolean(card.definitionExample?.trim()),
  );
  return {
    title: props.title,
    description: props.description,
    visibility: props.visibility,
    termLanguage: props.termLanguage,
    definitionLanguage: props.definitionLanguage,
    folderSlug: props.folderSlug,
    tags: props.tags ?? [],
    coverPreset: props.coverPreset || "grid",
    coverImageUrl: props.coverImageUrl,
    coverStorageId: props.coverStorageId,
    withExamples,
    cards:
      props.cards.length > 0
        ? props.cards.map((c) => ({
            ...c,
            termExample: c.termExample ?? "",
            definitionExample: c.definitionExample ?? "",
          }))
        : [blankCard(), blankCard()],
  };
}

function sameDraft(left: EditorDraft, right: EditorDraft) {
  if (
    left.title !== right.title ||
    left.description !== right.description ||
    left.visibility !== right.visibility ||
    left.termLanguage !== right.termLanguage ||
    left.definitionLanguage !== right.definitionLanguage ||
    left.folderSlug !== right.folderSlug ||
    left.coverPreset !== right.coverPreset ||
    (left.coverImageUrl ?? "") !== (right.coverImageUrl ?? "") ||
    left.withExamples !== right.withExamples ||
    left.tags.length !== right.tags.length ||
    left.cards.length !== right.cards.length
  ) {
    return false;
  }

  if (left.tags.some((tag, i) => tag !== right.tags[i])) return false;

  return left.cards.every(
    (card, index) =>
      card.term === right.cards[index]?.term &&
      card.definition === right.cards[index]?.definition &&
      (card.termExample ?? "") === (right.cards[index]?.termExample ?? "") &&
      (card.definitionExample ?? "") === (right.cards[index]?.definitionExample ?? "") &&
      (card.imageUrl ?? "") === (right.cards[index]?.imageUrl ?? ""),
  );
}

export function EditorScreen(props: EditorScreenProps) {
  const t = useTranslations("EditorPage");
  const common = useTranslations("Common");
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const focusId = params.get("card");

  const [pending, startTransition] = useTransition();
  const [baseline, setBaseline] = useState<EditorDraft>(() => draftFrom(props));
  const [draft, setDraft] = useState<EditorDraft>(() => draftFrom(props));
  const [activeCardId, setActiveCardId] = useState<string>(
    () => focusId ?? props.cards[0]?.id ?? "",
  );
  const [previewSide, setPreviewSide] = useState<"front" | "back">("front");
  const [tagInput, setTagInput] = useState("");
  const [error, setError] = useState<{ code: EditorSaveError; card?: number } | null>(null);
  const [importOpen, setImportOpen] = useState(false);
  const [imageModalCardId, setImageModalCardId] = useState<string | null>(null);
  const [discardOpen, setDiscardOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [draftStatus, setDraftStatus] = useState<"idle" | "saved">("idle");
  const { toast } = useToast();

  const dirty = !sameDraft(draft, baseline);
  const folderOptions = flattenFolderTree(props.folders);
  const activeCard =
    draft.cards.find((card) => card.id === activeCardId) ?? draft.cards[0] ?? null;
  const activeIndex = activeCard
    ? Math.max(
        0,
        draft.cards.findIndex((c) => c.id === activeCard.id),
      )
    : 0;

  useEffect(() => {
    if (dirty && draftStatus === "saved") {
      setDraftStatus("idle");
    }
  }, [dirty, draftStatus]);

  function setFocus(id: string | null) {
    if (id) setActiveCardId(id);
    const next = new URLSearchParams(params.toString());
    if (id) next.set("card", id);
    else next.delete("card");
    const search = next.toString();
    router.replace(search ? `${pathname}?${search}` : pathname, { scroll: false });
  }

  function updateCard(id: string, patch: Partial<EditorCardDraft>) {
    setDraft((current) => ({
      ...current,
      cards: current.cards.map((card) => (card.id === id ? { ...card, ...patch } : card)),
    }));
  }

  function addCard() {
    const card = blankCard();
    setDraft((current) => ({ ...current, cards: [...current.cards, card] }));
    setActiveCardId(card.id);
    setTimeout(() => {
      document.getElementById(`card-${card.id}-front`)?.focus();
    }, 30);
  }

  function deleteCard(id: string) {
    setDraft((current) => {
      const cards = current.cards.filter((card) => card.id !== id);
      const nextCards = cards.length > 0 ? cards : [blankCard()];
      if (activeCardId === id) {
        setActiveCardId(nextCards[0].id);
      }
      return { ...current, cards: nextCards };
    });
  }

  function importCards(imported: ParsedImportCard[]) {
    if (imported.length === 0) return;
    const importedHasExamples = imported.some(
      (item) => Boolean(item.termExample) || Boolean(item.definitionExample),
    );
    const newCards: EditorCardDraft[] = imported.map((item) => ({
      id: crypto.randomUUID(),
      term: item.term,
      definition: item.definition,
      termExample: item.termExample ?? "",
      definitionExample: item.definitionExample ?? "",
    }));

    setDraft((current) => {
      const nonEmptyExisting = current.cards.filter(
        (card) => stripRichText(card.term) !== "" || stripRichText(card.definition) !== "",
      );
      return {
        ...current,
        withExamples: current.withExamples || importedHasExamples,
        cards: [...nonEmptyExisting, ...newCards],
      };
    });
    setError(null);
  }

  function addTagFromInput() {
    const cleaned = tagInput.trim().replace(/^#/, "").replace(/\s+/g, "-").slice(0, 32);
    if (!cleaned) return;
    setDraft((current) => {
      if (current.tags.includes(cleaned) || current.tags.length >= 12) return current;
      return { ...current, tags: [...current.tags, cleaned] };
    });
    setTagInput("");
  }

  function removeTag(tag: string) {
    setDraft((current) => ({
      ...current,
      tags: current.tags.filter((item) => item !== tag),
    }));
  }

  function handleSaveLocalDraft() {
    try {
      window.localStorage.setItem(DRAFT_STORAGE_KEY, JSON.stringify(draft));
      setDraftStatus("saved");
      toast("Draft saved locally", "cyan");
    } catch {
      // Ignore storage quota errors
    }
  }

  function handleDiscard() {
    setDraft(baseline);
    setError(null);
    setDraftStatus("idle");
    toast("Unsaved changes discarded", "amber");
  }

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    startTransition(async () => {
      const result = await saveFlashcardSet({
        courseId: props.courseId,
        title: draft.title,
        description: draft.description,
        visibility: draft.visibility,
        termLanguage: draft.termLanguage,
        definitionLanguage: draft.definitionLanguage,
        folderSlug: draft.folderSlug,
        tags: draft.tags,
        coverPreset: draft.coverPreset,
        coverImageUrl: draft.coverImageUrl,
        coverStorageId: draft.coverStorageId,
        cards: draft.cards.map((card) => ({
          term: card.term,
          definition: card.definition,
          ...(draft.withExamples
            ? {
                termExample: card.termExample ?? "",
                definitionExample: card.definitionExample ?? "",
              }
            : {}),
          ...(card.imageUrl
            ? {
                imageUrl: card.imageUrl,
                imageStorageId: card.imageStorageId,
                imageAlt: card.imageAlt,
                imageCredit: card.imageCredit,
              }
            : {}),
        })),
      });

      if (!result.ok) {
        setError({ code: result.error, card: result.card });
        return;
      }

      try {
        window.localStorage.removeItem(DRAFT_STORAGE_KEY);
      } catch {
        // Ignore
      }

      const cards: EditorCardDraft[] =
        result.cards.length > 0
          ? result.cards.map((card) => ({
              id: card.id,
              term: card.term,
              definition: card.definition,
              termExample: card.termExample ?? "",
              definitionExample: card.definitionExample ?? "",
              imageUrl: card.imageUrl,
              imageStorageId: card.imageStorageId,
              imageAlt: card.imageAlt,
              imageCredit: card.imageCredit,
            }))
          : [blankCard()];
      const next: EditorDraft = {
        ...draft,
        title: draft.title.trim(),
        description: sanitizeRichText(draft.description),
        cards,
      };
      setDraft(next);
      setBaseline(next);
      setFocus(null);

      if (props.mode === "create") {
        toast(`Set “${next.title}” created`, "mint");
        router.push(result.href);
      } else {
        toast("Changes saved", "mint");
        router.refresh();
      }
    });
  }

  const filledCards = draft.cards.filter(
    (card) => stripRichText(card.term) || stripRichText(card.definition) || card.imageUrl,
  );
  const cardsWithImages = draft.cards.filter((card) => Boolean(card.imageUrl)).length;
  const incompleteCards = filledCards.filter(
    (card) => !stripRichText(card.term) || !stripRichText(card.definition),
  ).length;

  const imageModalCard = imageModalCardId
    ? draft.cards.find((c) => c.id === imageModalCardId) ?? null
    : null;

  const eyebrow = props.mode === "create" ? t("createEyebrow") : t("editEyebrow");
  const heading = props.mode === "create" ? t("createTitle") : t("editTitle");

  return (
    <div className="pb-28 lg:pb-24">
      <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="mb-1.5 font-mono text-[11px] uppercase tracking-wider text-cyan">
            {eyebrow}
          </p>
          <h1 className="text-2xl font-semibold tracking-tight sm:text-[28px]">{heading}</h1>
          <p className="mt-1 max-w-2xl text-sm text-muted">
            Cards support rich text, images, and inline code.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {props.mode === "edit" && props.courseId ? (
            <button
              type="button"
              disabled={pending}
              onClick={() => setDeleteOpen(true)}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-line bg-surface px-3 text-sm font-medium text-muted hover:border-rose/40 hover:bg-rose/10 hover:text-rose disabled:opacity-50"
            >
              <Trash2 className="h-3.5 w-3.5" />
              {t("deleteSet")}
            </button>
          ) : null}
          {props.permalink ? (
            <a
              href={props.permalink}
              className="inline-flex h-9 items-center rounded-lg border border-line bg-surface px-3 text-sm font-medium text-ink hover:bg-raised"
            >
              {t("viewSet")}
            </a>
          ) : null}
        </div>
      </div>

      <form
        id="set-editor"
        onSubmit={onSubmit}
        className="grid grid-cols-1 gap-6 xl:grid-cols-[minmax(0,1fr)_320px]"
      >
        <div className="min-w-0 space-y-6">
          {/* 01 · Set details */}
          <section className="rounded-xl border border-line bg-surface">
            <div className="flex items-center gap-3 border-b border-line px-5 py-4 sm:px-6">
              <span className="font-mono text-[11px] text-faint">01</span>
              <h2 className="font-semibold tracking-tight">{t("details")}</h2>
            </div>

            <div className="space-y-5 p-5 sm:p-6">
              <div>
                <label htmlFor="set-title" className="text-sm font-medium text-ink">
                  {t("title")} <span className="text-rose">*</span>
                </label>
                <input
                  id="set-title"
                  type="text"
                  value={draft.title}
                  onChange={(e) => setDraft((c) => ({ ...c, title: e.target.value }))}
                  placeholder={t("titlePlaceholder")}
                  required
                  className="mt-1.5 h-11 w-full rounded-lg border border-line bg-bg px-3.5 text-[15px] text-ink placeholder:text-faint focus:border-cyan/60 focus:outline-none focus:ring-2 focus:ring-cyan/15"
                />
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label htmlFor="set-folder" className="text-sm font-medium text-ink">
                    {t("folder")}
                  </label>
                  <select
                    id="set-folder"
                    value={draft.folderSlug ?? ""}
                    onChange={(e) =>
                      setDraft((c) => ({ ...c, folderSlug: e.target.value || null }))
                    }
                    className="mt-1.5 h-11 w-full rounded-lg border border-line bg-bg px-3 text-sm text-ink focus:border-cyan/60 focus:outline-none"
                  >
                    <option value="">{t("noFolder")}</option>
                    {folderOptions.map((item) => (
                      <option key={item.folder.slug} value={item.folder.slug}>
                        {item.pathLabel}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <span className="text-sm font-medium text-ink">{t("languages")}</span>
                  <div className="mt-1.5 flex items-center gap-2">
                    <select
                      aria-label={t("from")}
                      value={draft.termLanguage}
                      onChange={(e) =>
                        setDraft((c) => ({ ...c, termLanguage: e.target.value as Language }))
                      }
                      className="h-11 flex-1 rounded-lg border border-line bg-bg px-3 text-sm text-ink"
                    >
                      {languages.map((lang) => (
                        <option key={lang} value={lang}>
                          {common(`language.${lang}`)}
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      onClick={() =>
                        setDraft((c) => ({
                          ...c,
                          termLanguage: c.definitionLanguage,
                          definitionLanguage: c.termLanguage,
                        }))
                      }
                      aria-label="Swap languages"
                      className="grid h-10 w-10 shrink-0 place-items-center rounded-lg border border-line text-muted hover:bg-raised hover:text-ink"
                    >
                      <ArrowLeftRight className="h-4 w-4" />
                    </button>
                    <select
                      aria-label={t("to")}
                      value={draft.definitionLanguage}
                      onChange={(e) =>
                        setDraft((c) => ({
                          ...c,
                          definitionLanguage: e.target.value as Language,
                        }))
                      }
                      className="h-11 flex-1 rounded-lg border border-line bg-bg px-3 text-sm text-ink"
                    >
                      {languages.map((lang) => (
                        <option key={lang} value={lang}>
                          {common(`language.${lang}`)}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              </div>

              <div>
                <span className="mb-1.5 block text-sm font-medium text-ink">
                  {t("description")}
                </span>
                <RichTextEditor
                  id="set-desc"
                  value={draft.description}
                  onChange={(html) => setDraft((c) => ({ ...c, description: html }))}
                  placeholder={t("descriptionPlaceholder")}
                  maxLength={500}
                  minHeightClass="min-h-[110px]"
                  footerLabel="rich text · bold, italic, lists, inline code"
                  ariaLabel={t("description")}
                />
              </div>

              <div>
                <label htmlFor="set-tag-input" className="text-sm font-medium text-ink">
                  Tags
                </label>
                <div className="mt-1.5 flex min-h-[44px] flex-wrap items-center gap-1.5 rounded-lg border border-line bg-bg px-2.5 py-2 transition focus-within:border-cyan focus-within:ring-2 focus-within:ring-cyan/30">
                  {draft.tags.map((tag) => (
                    <span
                      key={tag}
                      className="inline-flex items-center gap-1 rounded-full bg-raised py-0.5 pl-2.5 pr-1 font-mono text-[11px] text-muted"
                    >
                      #{tag}
                      <button
                        type="button"
                        onClick={() => removeTag(tag)}
                        aria-label={`Remove ${tag}`}
                        className="grid h-4 w-4 place-items-center rounded-full hover:bg-line hover:text-ink"
                      >
                        <X className="h-2.5 w-2.5" />
                      </button>
                    </span>
                  ))}
                  <input
                    id="set-tag-input"
                    type="text"
                    value={tagInput}
                    onChange={(e) => setTagInput(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" || e.key === ",") {
                        e.preventDefault();
                        addTagFromInput();
                      } else if (e.key === "Backspace" && !tagInput && draft.tags.length > 0) {
                        removeTag(draft.tags[draft.tags.length - 1]);
                      }
                    }}
                    onBlur={addTagFromInput}
                    placeholder="Add tag + Enter"
                    className="w-auto min-w-[120px] flex-1 border-0 bg-transparent p-0 px-1 text-sm text-ink shadow-none outline-none ring-0 placeholder:text-faint focus:border-0 focus:ring-0 focus:outline-none focus-visible:outline-none"
                  />
                </div>
              </div>
            </div>
          </section>

          {/* 02 · Cover image */}
          <section className="rounded-xl border border-line bg-surface">
            <div className="flex items-center gap-3 border-b border-line px-5 py-4 sm:px-6">
              <span className="font-mono text-[11px] text-faint">02</span>
              <h2 className="font-semibold tracking-tight">Cover image</h2>
              <span className="ml-auto font-mono text-[11px] text-faint">
                16:9 · png, jpg, webp ≤ 5 MB
              </span>
            </div>
            <div className="p-5 sm:p-6">
              <CoverPicker
                preset={draft.coverPreset}
                imageUrl={draft.coverImageUrl}
                onSelectPreset={(preset) => setDraft((c) => ({ ...c, coverPreset: preset }))}
                onUploaded={({ url, storageId }) =>
                  setDraft((c) => ({
                    ...c,
                    coverPreset: "upload",
                    coverImageUrl: url,
                    coverStorageId: storageId,
                  }))
                }
              />
            </div>
          </section>

          {/* 03 · Cards */}
          <section className="rounded-xl border border-line bg-surface">
            <div className="flex flex-wrap items-center gap-3 border-b border-line px-5 py-4 sm:px-6">
              <span className="font-mono text-[11px] text-faint">03</span>
              <h2 className="font-semibold tracking-tight">{t("cards")}</h2>
              <span className="rounded bg-raised px-1.5 py-0.5 font-mono text-[11px] text-muted">
                {draft.cards.length}
              </span>
              <div className="ml-auto flex items-center gap-2">
                <label className="inline-flex cursor-pointer items-center gap-2 text-xs text-muted">
                  <input
                    type="checkbox"
                    checked={draft.withExamples}
                    onChange={(e) => setDraft((c) => ({ ...c, withExamples: e.target.checked }))}
                    className="h-3.5 w-3.5 rounded accent-[rgb(var(--cyan))]"
                  />
                  {t("formatExamples")}
                </label>
                <button
                  type="button"
                  onClick={() => setImportOpen(true)}
                  className="inline-flex h-8 items-center gap-1.5 rounded-md border border-line px-3 text-xs font-medium text-muted hover:bg-raised hover:text-ink"
                >
                  <FileUp className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">{t("importButton")}</span>
                </button>
              </div>
            </div>

            <div className="space-y-4 p-4 sm:p-5">
              <DragDropProvider
                onDragEnd={(event) => {
                  if (event.canceled) return;
                  setDraft((current) => ({
                    ...current,
                    cards: move(current.cards, event),
                  }));
                }}
              >
                {draft.cards.map((card, index) => (
                  <SortableCardRow
                    key={card.id}
                    card={card}
                    index={index}
                    isLast={index === draft.cards.length - 1}
                    active={card.id === activeCard?.id}
                    withExamples={draft.withExamples}
                    onActivate={() => setActiveCardId(card.id)}
                    onSideFocus={(side) => {
                      setActiveCardId(card.id);
                      setPreviewSide(side);
                    }}
                    onChange={(patch) => updateCard(card.id, patch)}
                    onOpenImage={() => setImageModalCardId(card.id)}
                    onRemoveImage={() =>
                      updateCard(card.id, {
                        imageUrl: undefined,
                        imageStorageId: undefined,
                        imageAlt: undefined,
                        imageCredit: undefined,
                      })
                    }
                    onDelete={() => deleteCard(card.id)}
                    onCmdEnter={addCard}
                  />
                ))}
              </DragDropProvider>
            </div>

            <div className="px-4 pb-5 sm:px-5">
              <button
                type="button"
                onClick={addCard}
                className="flex h-12 w-full items-center justify-center gap-2 rounded-xl border border-dashed border-line text-sm font-medium text-muted transition-colors hover:border-faint hover:bg-raised/40 hover:text-ink"
              >
                <Plus className="h-4 w-4 text-cyan" />
                {t("addCard")}
                <kbd className="ml-1 rounded border border-line px-1.5 py-0.5 font-mono text-[10px] text-faint">
                  ⌘ ↵
                </kbd>
              </button>
            </div>
          </section>
        </div>

        {/* Right rail */}
        <aside className="min-w-0 space-y-6 self-start xl:sticky xl:top-20">
          {/* Live preview */}
          <section className="overflow-hidden rounded-xl border border-line bg-surface">
            <div className="flex h-11 items-center justify-between border-b border-line px-4">
              <span className="font-mono text-[10px] uppercase tracking-wider text-faint">
                live preview · card {activeIndex + 1}
              </span>
              <button
                type="button"
                onClick={() => setPreviewSide((s) => (s === "front" ? "back" : "front"))}
                className="inline-flex h-7 items-center gap-1.5 rounded-md border border-line px-2.5 text-xs text-muted hover:bg-raised hover:text-ink"
              >
                <RotateCw className="h-3 w-3" />
                {previewSide === "front" ? "Back" : "Front"}
              </button>
            </div>
            <div className="h-24 border-b border-line">
              <SetCoverArt preset={draft.coverPreset} imageUrl={draft.coverImageUrl} />
            </div>
            <div className="p-5">
              <div className="font-mono text-[10px] tracking-wider text-cyan">
                FLASHCARD · {previewSide.toUpperCase()}
              </div>
              {previewSide === "front" && activeCard?.imageUrl ? (
                <div className="mt-3 overflow-hidden rounded-lg border border-line">
                  <img
                    src={activeCard.imageUrl}
                    alt={activeCard.imageAlt ?? ""}
                    className="max-h-40 w-full object-cover"
                  />
                </div>
              ) : null}
              <div
                className={cn(
                  "rte mt-3 min-h-[64px]",
                  "[&_a]:text-cyan [&_a]:underline [&_b]:font-semibold [&_code]:rounded [&_code]:bg-raised [&_code]:px-1.5 [&_code]:py-0.5 [&_code]:font-mono [&_code]:text-[0.85em] [&_code]:text-cyan [&_ol]:list-decimal [&_ol]:pl-5 [&_strong]:font-semibold [&_ul]:list-disc [&_ul]:pl-5",
                  previewSide === "front"
                    ? "text-xl font-semibold tracking-tight text-ink"
                    : "text-[15px] leading-relaxed text-muted",
                )}
                dangerouslySetInnerHTML={{
                  __html:
                    activeCard &&
                    stripRichText(
                      previewSide === "front" ? activeCard.term : activeCard.definition,
                    )
                      ? sanitizeRichText(
                          previewSide === "front" ? activeCard.term : activeCard.definition,
                        )
                      : `<span class="text-faint font-normal text-sm">Empty ${previewSide}</span>`,
                }}
              />
            </div>
          </section>

          {/* Summary */}
          <section className="rounded-xl border border-line bg-surface p-5">
            <div className="mb-3 font-mono text-[10px] uppercase tracking-wider text-faint">
              summary
            </div>
            <dl className="space-y-2 text-sm">
              <div className="flex justify-between">
                <dt className="text-muted">Cards</dt>
                <dd className="font-mono text-xs text-ink">{filledCards.length}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-muted">With images</dt>
                <dd className="font-mono text-xs text-ink">{cardsWithImages}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-muted">Incomplete</dt>
                <dd
                  className={cn(
                    "font-mono text-xs",
                    incompleteCards > 0 ? "text-amber" : "text-ink",
                  )}
                >
                  {incompleteCards}
                </dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-muted">Tags</dt>
                <dd className="font-mono text-xs text-ink">{draft.tags.length}</dd>
              </div>
            </dl>

            <div className="mt-5 border-t border-line pt-4">
              <div className="mb-2 text-sm font-medium text-ink">{t("visibility")}</div>
              <div className="grid grid-cols-2 gap-2 text-sm" role="radiogroup">
                {(
                  [
                    { value: "private", label: t("private"), icon: Lock },
                    { value: "public", label: t("public"), icon: Link2 },
                  ] as const
                ).map((item) => {
                  const Icon = item.icon;
                  const checked = draft.visibility === item.value;
                  return (
                    <button
                      key={item.value}
                      type="button"
                      role="radio"
                      aria-checked={checked}
                      onClick={() => setDraft((c) => ({ ...c, visibility: item.value }))}
                      className={cn(
                        "flex items-center gap-2 rounded-lg border px-3 py-2 text-left transition-colors",
                        checked
                          ? "border-cyan/50 bg-cyan/5 text-ink"
                          : "border-line text-muted hover:text-ink",
                      )}
                    >
                      <Icon className="h-3.5 w-3.5" />
                      {item.label}
                    </button>
                  );
                })}
              </div>
            </div>
          </section>
        </aside>
      </form>

      {/* Sticky bottom action bar */}
      <div className="fixed bottom-16 left-0 right-0 z-30 border-t border-line bg-surface/95 backdrop-blur lg:bottom-0 lg:left-64">
        <div className="mx-auto flex h-16 max-w-[1180px] items-center gap-3 px-4 sm:px-6 lg:px-8">
          {error ? (
            <span className="flex items-center gap-1.5 text-sm text-rose" role="alert">
              <AlertTriangle className="h-4 w-4 shrink-0" />
              {error.code === "card"
                ? t("errors.card", { number: error.card ?? 1 })
                : t(`errors.${error.code}`)}
            </span>
          ) : draftStatus === "saved" ? (
            <span className="flex items-center gap-2 text-sm text-cyan">
              <span className="h-2 w-2 rounded-full bg-cyan" />
              <span className="hidden sm:inline">Draft saved locally</span>
            </span>
          ) : dirty ? (
            <span className="flex items-center gap-2 text-sm text-muted">
              <span className="h-2 w-2 rounded-full bg-amber" />
              <span className="hidden sm:inline">Unsaved changes</span>
            </span>
          ) : (
            <span className="flex items-center gap-2 text-sm text-faint">
              <span className="h-2 w-2 rounded-full bg-mint" />
              <span className="hidden sm:inline">Up to date</span>
            </span>
          )}

          <div className="ml-auto flex items-center gap-2">
            {dirty ? (
              <button
                type="button"
                onClick={() => setDiscardOpen(true)}
                className="h-10 rounded-lg px-3 text-sm text-muted hover:text-ink sm:px-4"
              >
                Discard
              </button>
            ) : null}
            <button
              type="button"
              onClick={handleSaveLocalDraft}
              className="h-10 rounded-lg border border-line px-3 text-sm font-medium text-ink hover:bg-raised sm:px-4"
            >
              Save draft
            </button>
            <button
              type="submit"
              form="set-editor"
              disabled={pending}
              className="inline-flex h-10 items-center gap-2 rounded-lg bg-cyan px-4 text-sm font-semibold text-onaccent hover:brightness-110 disabled:opacity-50 sm:px-5"
            >
              <Check className="h-4 w-4" />
              {pending ? t("saving") : props.mode === "create" ? t("create") : t("save")}
            </button>
          </div>
        </div>
      </div>

      <ImportModal
        open={importOpen}
        onClose={() => setImportOpen(false)}
        onImport={importCards}
      />

      <CardImageModal
        open={Boolean(imageModalCard)}
        frontText={imageModalCard?.term ?? ""}
        backText={imageModalCard?.definition ?? ""}
        initialImage={
          imageModalCard?.imageUrl
            ? {
                imageUrl: imageModalCard.imageUrl,
                imageStorageId: imageModalCard.imageStorageId,
                imageAlt: imageModalCard.imageAlt,
                imageCredit: imageModalCard.imageCredit,
              }
            : undefined
        }
        onClose={() => setImageModalCardId(null)}
        onApply={(img: SelectedCardImage | null) => {
          if (!imageModalCardId) return;
          updateCard(imageModalCardId, {
            imageUrl: img?.imageUrl,
            imageStorageId: img?.imageStorageId,
            imageAlt: img?.imageAlt,
            imageCredit: img?.imageCredit,
          });
        }}
      />

      <ConfirmModal
        open={discardOpen}
        title="Discard unsaved changes?"
        body="Your recent edits to this flashcard set will be reverted to the last saved version."
        confirmLabel="Discard changes"
        cancelLabel="Keep editing"
        onConfirm={handleDiscard}
        onClose={() => setDiscardOpen(false)}
      />

      <DangerConfirmModal
        open={deleteOpen}
        title={`Delete “${draft.title || props.title}”?`}
        body="All cards in this set and their review history will be permanently removed."
        confirmText={draft.title || props.title}
        confirmLabel={t("deleteSet")}
        pending={pending}
        onClose={() => setDeleteOpen(false)}
        onConfirm={() => {
          if (!props.courseId) return;
          startTransition(async () => {
            const res = await deleteSet(props.courseId as Id<"courses">);
            if (res.ok) {
              setDeleteOpen(false);
              toast("Flashcard set deleted", "rose");
              router.push("/dashboard/library");
              router.refresh();
            }
          });
        }}
      />
    </div>
  );
}

function SortableCardRow({
  card,
  index,
  isLast,
  active,
  withExamples,
  onActivate,
  onSideFocus,
  onChange,
  onOpenImage,
  onRemoveImage,
  onDelete,
  onCmdEnter,
}: {
  card: EditorCardDraft;
  index: number;
  isLast: boolean;
  active: boolean;
  withExamples: boolean;
  onActivate: () => void;
  onSideFocus: (side: "front" | "back") => void;
  onChange: (patch: Partial<EditorCardDraft>) => void;
  onOpenImage: () => void;
  onRemoveImage: () => void;
  onDelete: () => void;
  onCmdEnter: () => void;
}) {
  const { ref, handleRef, isDragging } = useSortable({ id: card.id, index });
  const hasFront = Boolean(stripRichText(card.term));
  const hasBack = Boolean(stripRichText(card.definition));
  const incomplete = isLast && !hasFront && !hasBack ? false : !hasFront || !hasBack;

  return (
    <article
      ref={ref}
      onClick={onActivate}
      className={cn(
        "rounded-xl border bg-bg/40 transition-colors",
        active ? "border-cyan/50 ring-1 ring-cyan/20" : "border-line",
        isDragging && "opacity-60",
      )}
    >
      <div className="flex h-10 items-center gap-2 border-b border-line px-3">
        <button
          ref={handleRef}
          type="button"
          aria-label="Drag to reorder"
          className="cursor-grab px-1 text-faint hover:text-ink"
        >
          <GripVertical className="h-3.5 w-3.5" />
        </button>
        <span className="font-mono text-[11px] text-faint">
          #{String(index + 1).padStart(2, "0")}
        </span>
        {incomplete ? (
          <span className="inline-flex items-center gap-1 font-mono text-[10px] text-amber">
            <AlertTriangle className="h-3 w-3" />
            needs both sides
          </span>
        ) : null}
        <div className="ml-auto flex items-center gap-1">
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onOpenImage();
            }}
            className="inline-flex h-7 items-center gap-1.5 rounded-md px-2 text-xs text-muted hover:bg-raised hover:text-ink"
          >
            <ImageIcon className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">{card.imageUrl ? "Change" : "Image"}</span>
          </button>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onDelete();
            }}
            aria-label="Delete card"
            className="grid h-7 w-7 place-items-center rounded-md text-faint hover:bg-rose/10 hover:text-rose"
          >
            <Trash2 className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      <div className="grid divide-y divide-line md:grid-cols-2 md:divide-x md:divide-y-0">
        <div className="min-w-0">
          <div className="px-3 pt-2">
            <span className="font-mono text-[10px] uppercase tracking-wider text-faint">
              Front · term
            </span>
          </div>
          <RichTextEditor
            id={`card-${card.id}-front`}
            compact
            value={card.term}
            onChange={(html) => onChange({ term: html })}
            onFocus={() => onSideFocus("front")}
            onCmdEnter={onCmdEnter}
            placeholder="e.g. la manzana"
            minHeightClass="min-h-[64px]"
            textClassName="font-medium"
            ariaLabel="Front term"
          />
          {withExamples ? (
            <div className="border-t border-line/60 px-3 py-2">
              <input
                type="text"
                value={card.termExample ?? ""}
                onChange={(e) => onChange({ termExample: e.target.value })}
                placeholder="Front example sentence (optional)"
                className="w-full bg-transparent text-xs text-muted placeholder:text-faint focus:outline-none"
              />
            </div>
          ) : null}
        </div>

        <div className="min-w-0">
          <div className="px-3 pt-2">
            <span className="font-mono text-[10px] uppercase tracking-wider text-faint">
              Back · answer
            </span>
          </div>
          <RichTextEditor
            id={`card-${card.id}-back`}
            compact
            value={card.definition}
            onChange={(html) => onChange({ definition: html })}
            onFocus={() => onSideFocus("back")}
            onCmdEnter={onCmdEnter}
            placeholder="e.g. apple"
            minHeightClass="min-h-[64px]"
            ariaLabel="Back definition"
          />
          {withExamples ? (
            <div className="border-t border-line/60 px-3 py-2">
              <input
                type="text"
                value={card.definitionExample ?? ""}
                onChange={(e) => onChange({ definitionExample: e.target.value })}
                placeholder="Back example sentence (optional)"
                className="w-full bg-transparent text-xs text-muted placeholder:text-faint focus:outline-none"
              />
            </div>
          ) : null}
        </div>
      </div>

      {card.imageUrl ? (
        <div className="flex items-center gap-3 border-t border-line px-3 py-2.5">
          <div className="relative inline-block shrink-0">
            <img
              src={card.imageUrl}
              alt={card.imageAlt ?? "Card image"}
              className="h-16 w-20 rounded-lg border border-line object-cover"
            />
            <button
              type="button"
              onClick={onRemoveImage}
              aria-label="Remove image"
              className="absolute -right-2 -top-2 grid h-5 w-5 place-items-center rounded-full border border-line bg-surface text-muted hover:text-rose"
            >
              <X className="h-3 w-3" />
            </button>
          </div>
          <div className="min-w-0 text-xs">
            <div className="truncate font-medium text-ink">{card.imageAlt ?? "Card image"}</div>
            {card.imageCredit ? (
              <div className="truncate font-mono text-[10px] text-faint">{card.imageCredit}</div>
            ) : null}
          </div>
        </div>
      ) : null}
    </article>
  );
}
