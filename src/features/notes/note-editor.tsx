"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import {
  AlignLeft,
  ArrowDown,
  ArrowUp,
  Code2,
  Eye,
  Heading2,
  Headphones,
  Image as ImageIcon,
  Pencil,
  Plus,
  Quote,
  Trash2,
  X,
} from "lucide-react";
import { deleteUserNote, saveUserNote } from "@/lib/actions/notes";
import { speak } from "@/lib/actions/speach";
import { Button } from "@/components/ui/button";
import { CardImageModal } from "@/features/editor/card-image-modal";
import { CODE_LANGUAGES, CodeBlock } from "@/features/notes/code-block";
import type { NoteBlockType, NoteParagraph } from "@/lib/convex/notes";
import type { Language } from "@/types/interfaces";

type FolderOption = {
  slug: string;
  title: string;
};

type DraftBlock = {
  key: string;
  type: NoteBlockType;
  primary: string;
  secondary: string;
  language?: string;
  imageUrl?: string;
  imageStorageId?: string;
  imageCredit?: string;
};

type LayoutMode = "side" | "interlinear" | "original";

const BLOCK_META: Record<
  NoteBlockType,
  { label: string; group: "translatable" | "shared"; description: string }
> = {
  heading: {
    label: "Heading",
    group: "translatable",
    description: "Bilingual section title",
  },
  paragraph: {
    label: "Paragraph",
    group: "translatable",
    description: "Aligned body text",
  },
  quote: {
    label: "Quote",
    group: "translatable",
    description: "Highlighted callout or quote",
  },
  code: {
    label: "Code snippet",
    group: "shared",
    description: "Syntax-highlighted code block",
  },
  image: {
    label: "Image",
    group: "shared",
    description: "Shared illustration or diagram",
  },
};

function makeBlock(type: NoteBlockType): DraftBlock {
  return {
    key: `blk-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    type,
    primary: "",
    secondary: "",
    ...(type === "code" ? { language: "typescript" } : {}),
  };
}

export function NoteEditor({
  noteId,
  title,
  titleSecondary,
  primaryLanguage,
  secondaryLanguage,
  folderSlug: initialFolderSlug = null,
  tags: initialTags = [],
  folders = [],
  paragraphs,
}: {
  noteId?: string;
  title: string;
  titleSecondary: string;
  primaryLanguage: Language;
  secondaryLanguage: Language;
  folderSlug?: string | null;
  tags?: string[];
  folders?: FolderOption[];
  paragraphs: NoteParagraph[];
}) {
  const t = useTranslations("NotePage");
  const languages = useTranslations("Common");
  const router = useRouter();

  const [draftTitle, setDraftTitle] = useState(title);
  const [draftTitleSecondary, setDraftTitleSecondary] = useState(titleSecondary);
  const [primary, setPrimary] = useState<Language>(primaryLanguage);
  const [secondary, setSecondary] = useState<Language>(secondaryLanguage);
  const [folderSlug, setFolderSlug] = useState<string | null>(initialFolderSlug);
  const [tags, setTags] = useState<string[]>(initialTags);
  const [tagDraft, setTagDraft] = useState("");
  const [layout, setLayout] = useState<LayoutMode>("side");

  const [blocks, setBlocks] = useState<DraftBlock[]>(() =>
    (paragraphs.length > 0 ? paragraphs : [{ type: "paragraph" as const, primary: "", secondary: "" }]).map(
      (item, index) => ({
        key: `row-${index}`,
        type: item.type ?? "paragraph",
        primary: item.primary,
        secondary: item.secondary,
        language: item.language,
        imageUrl: item.imageUrl,
        imageStorageId: item.imageStorageId,
        imageCredit: item.imageCredit,
      }),
    ),
  );

  const [pickerOpen, setPickerOpen] = useState(false);
  const [codePreviewKeys, setCodePreviewKeys] = useState<Record<string, boolean>>({});
  const [imageModalKey, setImageModalKey] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [pending, setPending] = useState(false);
  const pickerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!pickerOpen) return;
    function onDocClick(event: MouseEvent) {
      if (pickerRef.current && !pickerRef.current.contains(event.target as Node)) {
        setPickerOpen(false);
      }
    }
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") setPickerOpen(false);
    }
    document.addEventListener("mousedown", onDocClick);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDocClick);
      document.removeEventListener("keydown", onKey);
    };
  }, [pickerOpen]);

  function updateBlock(key: string, patch: Partial<DraftBlock>) {
    setSaved(false);
    setBlocks((current) => current.map((block) => (block.key === key ? { ...block, ...patch } : block)));
  }

  function addBlock(type: NoteBlockType) {
    const next = makeBlock(type);
    setSaved(false);
    setBlocks((current) => [...current, next]);
    setPickerOpen(false);
    if (type === "image") {
      setImageModalKey(next.key);
    }
  }

  function moveBlock(index: number, direction: -1 | 1) {
    const target = index + direction;
    if (target < 0 || target >= blocks.length) return;
    setSaved(false);
    setBlocks((current) => {
      const next = [...current];
      const [moved] = next.splice(index, 1);
      next.splice(target, 0, moved);
      return next;
    });
  }

  function removeBlock(key: string) {
    setSaved(false);
    setBlocks((current) => {
      const next = current.filter((item) => item.key !== key);
      return next.length > 0 ? next : [makeBlock("paragraph")];
    });
  }

  function addTagFromInput() {
    const cleaned = tagDraft.trim().replace(/^#/, "").replace(/\s+/g, "-").toLowerCase().slice(0, 32);
    if (!cleaned) {
      setTagDraft("");
      return;
    }
    if (!tags.includes(cleaned) && tags.length < 10) {
      setSaved(false);
      setTags((prev) => [...prev, cleaned]);
    }
    setTagDraft("");
  }

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    setPending(true);
    setError(null);
    const result = await saveUserNote({
      noteId,
      title: draftTitle,
      titleSecondary: draftTitleSecondary,
      primaryLanguage: primary,
      secondaryLanguage: secondary,
      folderSlug,
      tags,
      paragraphs: blocks.map((block) => ({
        type: block.type,
        primary: block.primary,
        secondary: block.secondary,
        language: block.language,
        imageUrl: block.imageUrl,
        imageStorageId: block.imageStorageId,
        imageCredit: block.imageCredit,
      })),
    });
    setPending(false);

    if (!result.ok) {
      setError(t(`errors.${result.error}`));
      return;
    }

    if (result.href) {
      router.push(result.href);
      return;
    }

    setSaved(true);
    router.refresh();
  }

  const activeImageBlock = imageModalKey ? blocks.find((b) => b.key === imageModalKey) ?? null : null;
  const primaryLabel = languages(`language.${primary}`);
  const secondaryLabel = languages(`language.${secondary}`);

  return (
    <form onSubmit={onSubmit} className="mx-auto w-full max-w-4xl pb-12">
      {/* Top eyebrow & actions */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="font-mono text-[11px] tracking-wider text-cyan uppercase">
          {t("editorEyebrow")}
        </p>
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => {
              const text = [
                draftTitle,
                ...blocks
                  .filter((b) => b.type !== "code" && b.type !== "image")
                  .map((b) => b.primary),
              ]
                .filter(Boolean)
                .join(". ");
              if (!text) return;
              try {
                speak(text, primary);
              } catch {
                // Speech is optional.
              }
            }}
            className="inline-flex items-center gap-1.5 text-sm text-muted hover:text-ink"
          >
            <Headphones className="h-3.5 w-3.5 text-cyan" />
            {t("listen")}
          </button>
          <span className="font-mono text-[11px] text-faint">
            {saved ? t("saved") : t("unsaved")}
          </span>
        </div>
      </div>

      {/* Meta row: Folder + Tags */}
      <div className="mt-4 flex flex-wrap items-center gap-2.5">
        {folders.length > 0 ? (
          <select
            aria-label="Folder"
            value={folderSlug ?? ""}
            onChange={(event) => {
              setSaved(false);
              setFolderSlug(event.target.value || null);
            }}
            className="!h-9 !w-auto min-w-[160px] !rounded-lg !py-1 text-xs"
          >
            <option value="">No folder</option>
            {folders.map((folder) => (
              <option key={folder.slug} value={folder.slug}>
                {folder.title}
              </option>
            ))}
          </select>
        ) : null}

        <div className="flex min-h-[36px] flex-1 flex-wrap items-center gap-1.5 rounded-lg border border-line bg-surface px-2.5 py-1 transition focus-within:border-cyan focus-within:ring-2 focus-within:ring-cyan/30">
          {tags.map((tag) => (
            <span
              key={tag}
              className="inline-flex items-center gap-1 rounded-full bg-raised py-0.5 pl-2.5 pr-1 font-mono text-[11px] text-muted"
            >
              #{tag}
              <button
                type="button"
                onClick={() => {
                  setSaved(false);
                  setTags((prev) => prev.filter((item) => item !== tag));
                }}
                aria-label={`Remove ${tag}`}
                className="grid h-4 w-4 place-items-center rounded-full hover:bg-line hover:text-ink"
              >
                <X className="h-2.5 w-2.5" />
              </button>
            </span>
          ))}
          <input
            type="text"
            value={tagDraft}
            onChange={(e) => setTagDraft(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" || e.key === ",") {
                e.preventDefault();
                addTagFromInput();
              } else if (e.key === "Backspace" && !tagDraft && tags.length > 0) {
                setSaved(false);
                setTags((prev) => prev.slice(0, -1));
              }
            }}
            onBlur={addTagFromInput}
            placeholder="Add tag + Enter"
            className="w-auto min-w-[110px] flex-1 border-0 bg-transparent p-0 px-1 text-xs text-ink shadow-none outline-none ring-0 placeholder:text-faint focus:border-0 focus:ring-0 focus:outline-none focus-visible:outline-none"
          />
        </div>
      </div>

      {/* Language & Layout bar */}
      <div className="mt-3 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-line bg-surface px-3 py-2">
        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label="Primary language"
            value={primary}
            onChange={(event) => {
              const next = event.target.value as Language;
              setSaved(false);
              setPrimary(next);
              if (next === secondary) {
                setSecondary(next === "english" ? "polish" : "english");
              }
            }}
            className="!h-8 !w-auto !rounded-md !py-1 text-xs"
          >
            <option value="english">{languages("language.english")}</option>
            <option value="polish">{languages("language.polish")}</option>
          </select>
          <span className="font-mono text-xs text-faint">→</span>
          <select
            aria-label="Secondary language"
            value={secondary}
            onChange={(event) => {
              const next = event.target.value as Language;
              setSaved(false);
              setSecondary(next);
              if (next === primary) {
                setPrimary(next === "english" ? "polish" : "english");
              }
            }}
            className="!h-8 !w-auto !rounded-md !py-1 text-xs"
          >
            <option value="english">{languages("language.english")}</option>
            <option value="polish">{languages("language.polish")}</option>
          </select>
        </div>

        <div className="flex rounded-lg bg-raised p-0.5 text-xs font-medium" role="group" aria-label="Layout">
          {(
            [
              { id: "side", label: "Side by side" },
              { id: "interlinear", label: "Interlinear" },
              { id: "original", label: "Original" },
            ] as const
          ).map((mode) => (
            <button
              key={mode.id}
              type="button"
              onClick={() => setLayout(mode.id)}
              className={`h-7 rounded-md px-2.5 transition ${
                layout === mode.id ? "bg-surface text-ink shadow-sm" : "text-muted hover:text-ink"
              }`}
            >
              {mode.label}
            </button>
          ))}
        </div>
      </div>

      {/* Main aligned sheet */}
      <section className="mt-4 rounded-xl border border-line bg-surface">
        {/* Column headers in Side-by-side mode */}
        {layout === "side" ? (
          <div className="hidden grid-cols-2 border-b border-line bg-raised/40 sm:grid">
            <div className="px-5 py-2 font-mono text-[11px] uppercase tracking-wider text-faint">
              {primaryLabel} · original
            </div>
            <div className="border-l border-line px-5 py-2 font-mono text-[11px] uppercase tracking-wider text-faint">
              {secondaryLabel} · translation
            </div>
          </div>
        ) : null}

        {/* Note Title row */}
        <div
          className={`border-b border-line ${
            layout === "side" ? "grid sm:grid-cols-2" : "space-y-2.5 p-5"
          }`}
        >
          <div className={layout === "side" ? "p-4 sm:p-5" : ""}>
            <input
              value={draftTitle}
              onChange={(event) => {
                setSaved(false);
                setDraftTitle(event.target.value);
              }}
              placeholder={t("titlePlaceholder")}
              aria-label={t("titleLabel", { language: primaryLabel })}
              className="!border-0 !bg-transparent !p-0 !text-2xl !font-semibold !tracking-tight !shadow-none !ring-0 placeholder:text-faint focus:!ring-0 focus-visible:!outline-none"
            />
          </div>
          {layout !== "original" ? (
            <div
              className={
                layout === "side" ? "border-t border-line p-4 sm:border-t-0 sm:border-l sm:p-5" : ""
              }
            >
              <input
                value={draftTitleSecondary}
                onChange={(event) => {
                  setSaved(false);
                  setDraftTitleSecondary(event.target.value);
                }}
                placeholder={`${secondaryLabel} title (optional)`}
                aria-label={t("titleLabel", { language: secondaryLabel })}
                className="!border-0 !bg-transparent !p-0 !text-xl !font-medium !text-muted !shadow-none !ring-0 placeholder:text-faint focus:!ring-0 focus-visible:!outline-none"
              />
            </div>
          ) : null}
        </div>

        {/* Blocks list */}
        <div className="divide-y divide-line">
          {blocks.map((block, index) => {
            const isShared = block.type === "code" || block.type === "image";
            const isCodePreview = Boolean(codePreviewKeys[block.key]);

            return (
              <div key={block.key} className="group">
                {/* Block chrome bar */}
                <div className="flex items-center justify-between gap-2 bg-raised/25 px-4 py-1.5 sm:px-5">
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-[10px] uppercase tracking-wider text-faint">
                      {String(index + 1).padStart(2, "0")} · {BLOCK_META[block.type].label}
                    </span>
                    <span
                      className={`rounded px-1.5 py-0.5 font-mono text-[9px] uppercase tracking-wider ${
                        isShared ? "bg-cyan/10 text-cyan" : "bg-violet/10 text-violet"
                      }`}
                    >
                      {isShared ? "Shared" : "Translatable"}
                    </span>
                  </div>

                  <div className="flex items-center gap-1">
                    {block.type === "code" ? (
                      <>
                        <select
                          aria-label="Code language"
                          value={block.language ?? "typescript"}
                          onChange={(e) => updateBlock(block.key, { language: e.target.value })}
                          className="!h-7 !w-auto !rounded-md !border-line !bg-bg !py-0 !pl-2 !pr-6 font-mono text-[11px]"
                        >
                          {CODE_LANGUAGES.map((lang) => (
                            <option key={lang.value} value={lang.value}>
                              {lang.label}
                            </option>
                          ))}
                        </select>
                        <button
                          type="button"
                          onClick={() =>
                            setCodePreviewKeys((prev) => ({
                              ...prev,
                              [block.key]: !prev[block.key],
                            }))
                          }
                          className="inline-flex h-7 items-center gap-1 rounded-md border border-line bg-surface px-2 font-mono text-[11px] text-muted hover:text-ink"
                        >
                          {isCodePreview ? (
                            <>
                              <Pencil className="h-3 w-3" /> Edit
                            </>
                          ) : (
                            <>
                              <Eye className="h-3 w-3" /> Preview
                            </>
                          )}
                        </button>
                      </>
                    ) : null}

                    <button
                      type="button"
                      disabled={index === 0}
                      onClick={() => moveBlock(index, -1)}
                      aria-label="Move block up"
                      className="grid h-7 w-7 place-items-center rounded text-faint hover:bg-raised hover:text-ink disabled:opacity-30"
                    >
                      <ArrowUp className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      disabled={index === blocks.length - 1}
                      onClick={() => moveBlock(index, 1)}
                      aria-label="Move block down"
                      className="grid h-7 w-7 place-items-center rounded text-faint hover:bg-raised hover:text-ink disabled:opacity-30"
                    >
                      <ArrowDown className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => removeBlock(block.key)}
                      aria-label="Remove block"
                      className="grid h-7 w-7 place-items-center rounded text-faint hover:bg-rose/10 hover:text-rose"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>

                {/* Block content */}
                {block.type === "code" ? (
                  <div className="p-4 sm:p-5">
                    {isCodePreview && block.primary.trim() ? (
                      <CodeBlock
                        code={block.primary}
                        language={block.language ?? "typescript"}
                      />
                    ) : (
                      <textarea
                        rows={6}
                        value={block.primary}
                        onChange={(e) => updateBlock(block.key, { primary: e.target.value })}
                        placeholder="// Paste or write code here..."
                        spellCheck={false}
                        className="!min-h-[120px] !rounded-xl !bg-[#0b1020] !font-mono !text-[13px] !leading-relaxed !text-ink"
                      />
                    )}
                  </div>
                ) : block.type === "image" ? (
                  <div className="p-4 sm:p-5">
                    {block.imageUrl ? (
                      <div className="overflow-hidden rounded-xl border border-line bg-bg/60">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={block.imageUrl}
                          alt={block.primary || "Note image"}
                          className="max-h-[340px] w-full object-contain"
                        />
                        <div className="flex flex-wrap items-center gap-2 border-t border-line bg-surface px-3 py-2">
                          <input
                            type="text"
                            value={block.primary}
                            onChange={(e) => updateBlock(block.key, { primary: e.target.value })}
                            placeholder="Optional caption..."
                            className="w-auto flex-1 border-0 bg-transparent p-0 text-xs text-muted shadow-none outline-none ring-0 placeholder:text-faint focus:border-0 focus:ring-0 focus:outline-none focus-visible:outline-none"
                          />
                          <button
                            type="button"
                            onClick={() => setImageModalKey(block.key)}
                            className="rounded-md border border-line px-2.5 py-1 text-xs text-muted hover:bg-raised hover:text-ink"
                          >
                            Change image
                          </button>
                        </div>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setImageModalKey(block.key)}
                        className="flex h-28 w-full flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-line bg-bg/40 text-sm text-muted transition hover:border-cyan/60 hover:text-ink"
                      >
                        <ImageIcon className="h-5 w-5 text-cyan" />
                        <span>Choose from Wikimedia Commons, upload, or paste (⌘V)</span>
                      </button>
                    )}
                  </div>
                ) : (
                  /* Translatable block: heading | paragraph | quote */
                  <div
                    className={
                      layout === "side" ? "grid sm:grid-cols-2" : "space-y-3 p-4 sm:p-5"
                    }
                  >
                    <div className={layout === "side" ? "p-4 sm:p-5" : ""}>
                      {layout !== "side" ? (
                        <span className="mb-1 block font-mono text-[10px] uppercase text-faint">
                          {primaryLabel}
                        </span>
                      ) : null}
                      {block.type === "heading" ? (
                        <input
                          value={block.primary}
                          onChange={(e) => updateBlock(block.key, { primary: e.target.value })}
                          placeholder={`Section heading (${primaryLabel})`}
                          className="!border-0 !bg-transparent !p-0 !text-xl !font-semibold !tracking-tight !shadow-none !ring-0 placeholder:text-faint focus:!ring-0 focus-visible:!outline-none"
                        />
                      ) : (
                        <textarea
                          rows={block.type === "quote" ? 2 : 3}
                          value={block.primary}
                          onChange={(e) => updateBlock(block.key, { primary: e.target.value })}
                          placeholder={
                            block.type === "quote"
                              ? `Quote or takeaway (${primaryLabel})`
                              : t("primaryPlaceholder")
                          }
                          className={`!min-h-[68px] !border-0 !bg-transparent !p-0 !text-[15px] !leading-relaxed !shadow-none !ring-0 placeholder:text-faint focus:!ring-0 focus-visible:!outline-none ${
                            block.type === "quote" ? "!border-l-2 !border-cyan/60 !pl-3 !italic" : ""
                          }`}
                        />
                      )}
                    </div>

                    {layout !== "original" ? (
                      <div
                        className={
                          layout === "side"
                            ? "border-t border-line p-4 sm:border-t-0 sm:border-l sm:p-5"
                            : "border-t border-line/60 pt-3"
                        }
                      >
                        {layout !== "side" ? (
                          <span className="mb-1 block font-mono text-[10px] uppercase text-faint">
                            {secondaryLabel}
                          </span>
                        ) : null}
                        {block.type === "heading" ? (
                          <input
                            value={block.secondary}
                            onChange={(e) => updateBlock(block.key, { secondary: e.target.value })}
                            placeholder={`Section heading (${secondaryLabel})`}
                            className="!border-0 !bg-transparent !p-0 !text-xl !font-medium !text-muted !shadow-none !ring-0 placeholder:text-faint focus:!ring-0 focus-visible:!outline-none"
                          />
                        ) : (
                          <textarea
                            rows={block.type === "quote" ? 2 : 3}
                            value={block.secondary}
                            onChange={(e) => updateBlock(block.key, { secondary: e.target.value })}
                          placeholder={
                            block.type === "quote"
                              ? `Quote or takeaway (${secondaryLabel})`
                              : t("secondaryPlaceholder")
                          }
                            className={`!min-h-[68px] !border-0 !bg-transparent !p-0 !text-[15px] !leading-relaxed !text-muted !shadow-none !ring-0 placeholder:text-faint focus:!ring-0 focus-visible:!outline-none ${
                              block.type === "quote"
                                ? "!border-l-2 !border-violet/60 !pl-3 !italic"
                                : ""
                            }`}
                          />
                        )}
                      </div>
                    ) : null}
                  </div>
                )}
              </div>
            );
          })}
        </div>

        {/* WordPress-style single + Block Inserter */}
        <div className="relative border-t border-line px-4 py-3 sm:px-5" ref={pickerRef}>
          <button
            type="button"
            onClick={() => setPickerOpen((open) => !open)}
            aria-expanded={pickerOpen}
            aria-haspopup="menu"
            className="inline-flex h-9 items-center gap-2 rounded-lg border border-dashed border-line bg-bg/50 px-3.5 text-sm font-medium text-muted transition hover:border-cyan/60 hover:bg-raised hover:text-ink"
          >
            <Plus className="h-4 w-4 text-cyan" />
            Add
          </button>

          {pickerOpen ? (
            <div
              role="menu"
              className="absolute bottom-full left-4 z-30 mb-2 w-72 rounded-xl border border-line bg-surface p-2 shadow-2xl shadow-black/40 sm:left-5"
            >
              <p className="px-2.5 py-1 font-mono text-[10px] uppercase tracking-wider text-violet">
                Translatable
              </p>
              <div className="space-y-0.5">
                {(
                  [
                    { type: "heading" as const, icon: Heading2 },
                    { type: "paragraph" as const, icon: AlignLeft },
                    { type: "quote" as const, icon: Quote },
                  ] as const
                ).map(({ type, icon: Icon }) => (
                  <button
                    key={type}
                    type="button"
                    role="menuitem"
                    onClick={() => addBlock(type)}
                    className="flex w-full items-center gap-3 rounded-lg px-2.5 py-2 text-left transition hover:bg-raised"
                  >
                    <span className="grid h-8 w-8 shrink-0 place-items-center rounded-md border border-line bg-bg text-violet">
                      <Icon className="h-4 w-4" />
                    </span>
                    <span className="min-w-0">
                      <span className="block text-sm font-medium text-ink">
                        {BLOCK_META[type].label}
                      </span>
                      <span className="block text-[11px] text-faint">
                        {BLOCK_META[type].description}
                      </span>
                    </span>
                  </button>
                ))}
              </div>

              <div className="my-2 border-t border-line" />

              <p className="px-2.5 py-1 font-mono text-[10px] uppercase tracking-wider text-cyan">
                Shared across languages
              </p>
              <div className="space-y-0.5">
                {(
                  [
                    { type: "code" as const, icon: Code2 },
                    { type: "image" as const, icon: ImageIcon },
                  ] as const
                ).map(({ type, icon: Icon }) => (
                  <button
                    key={type}
                    type="button"
                    role="menuitem"
                    onClick={() => addBlock(type)}
                    className="flex w-full items-center gap-3 rounded-lg px-2.5 py-2 text-left transition hover:bg-raised"
                  >
                    <span className="grid h-8 w-8 shrink-0 place-items-center rounded-md border border-line bg-bg text-cyan">
                      <Icon className="h-4 w-4" />
                    </span>
                    <span className="min-w-0">
                      <span className="block text-sm font-medium text-ink">
                        {BLOCK_META[type].label}
                      </span>
                      <span className="block text-[11px] text-faint">
                        {BLOCK_META[type].description}
                      </span>
                    </span>
                  </button>
                ))}
              </div>
            </div>
          ) : null}
        </div>
      </section>

      {error ? <p className="mt-4 text-sm text-rose">{error}</p> : null}

      <div className="mt-6 flex flex-wrap items-center justify-between gap-3">
        {noteId ? (
          <Button
            type="button"
            variant="ghost"
            className="text-rose hover:bg-rose/10 hover:text-rose"
            disabled={pending}
            onClick={async () => {
              if (!window.confirm(t("confirmDeleteNote", { title: draftTitle || title }))) {
                return;
              }
              setPending(true);
              const res = await deleteUserNote(noteId);
              setPending(false);
              if (res.ok) {
                router.push("/dashboard/library?tab=notes");
                router.refresh();
              }
            }}
          >
            <Trash2 className="h-4 w-4" />
            {t("deleteNote")}
          </Button>
        ) : (
          <div />
        )}
        <Button type="submit" disabled={pending}>
          {pending ? t("saving") : t("save")}
        </Button>
      </div>

      {/* Image picker modal for shared Image blocks */}
      <CardImageModal
        open={Boolean(activeImageBlock)}
        frontText={draftTitle}
        backText={activeImageBlock?.primary ?? ""}
        initialImage={
          activeImageBlock?.imageUrl
            ? {
                imageUrl: activeImageBlock.imageUrl,
                imageStorageId: activeImageBlock.imageStorageId,
                imageAlt: activeImageBlock.primary,
                imageCredit: activeImageBlock.imageCredit,
              }
            : undefined
        }
        onClose={() => setImageModalKey(null)}
        onApply={(image) => {
          if (imageModalKey) {
            updateBlock(imageModalKey, {
              imageUrl: image?.imageUrl,
              imageStorageId: image?.imageStorageId,
              imageCredit: image?.imageCredit,
              ...(image?.imageAlt && !activeImageBlock?.primary
                ? { primary: image.imageAlt }
                : {}),
            });
          }
          setImageModalKey(null);
        }}
      />
    </form>
  );
}
