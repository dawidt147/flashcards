"use client";

import { useState, useTransition, type FormEvent } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useTranslations } from "next-intl";
import {
  ArrowLeftRight,
  Bold,
  Code,
  GripVertical,
  Image as ImageIcon,
  Italic,
  List,
  Mic,
  Trash2,
} from "lucide-react";
import { DragDropProvider } from "@dnd-kit/react";
import { useSortable } from "@dnd-kit/react/sortable";
import { move } from "@dnd-kit/helpers";
import type { Id } from "@/root/convex/_generated/dataModel";
import { saveFlashcardSet, type EditorSaveError } from "@/lib/actions/editor";
import { deleteSet } from "@/lib/actions/library";
import { ImportModal } from "@/features/editor/import-modal";
import type { ParsedImportCard } from "@/lib/import/parse-cards";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/ui/cn";
import { flattenFolderTree } from "@/lib/folders/tree";
import type { Language } from "@/types/interfaces";

export type EditorFolder = {
  slug: string;
  title: string;
};

export type EditorCardDraft = {
  id: string;
  term: string;
  definition: string;
  termExample?: string;
  definitionExample?: string;
};

type EditorDraft = {
  title: string;
  description: string;
  visibility: "public" | "private";
  termLanguage: Language;
  definitionLanguage: Language;
  folderSlug: string | null;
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
  folders: EditorFolder[];
  cards: EditorCardDraft[];
};

const languages: Language[] = ["english", "polish"];

function blankCard(): EditorCardDraft {
  return { id: crypto.randomUUID(), term: "", definition: "", termExample: "", definitionExample: "" };
}

function sameDraft(left: EditorDraft, right: EditorDraft) {
  if (
    left.title !== right.title ||
    left.description !== right.description ||
    left.visibility !== right.visibility ||
    left.termLanguage !== right.termLanguage ||
    left.definitionLanguage !== right.definitionLanguage ||
    left.folderSlug !== right.folderSlug ||
    left.withExamples !== right.withExamples ||
    left.cards.length !== right.cards.length
  ) {
    return false;
  }

  return left.cards.every(
    (card, index) =>
      card.term === right.cards[index]?.term &&
      card.definition === right.cards[index]?.definition &&
      (card.termExample ?? "") === (right.cards[index]?.termExample ?? "") &&
      (card.definitionExample ?? "") === (right.cards[index]?.definitionExample ?? ""),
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
  const [error, setError] = useState<{ code: EditorSaveError; card?: number } | null>(null);
  const [importOpen, setImportOpen] = useState(false);
  const dirty = !sameDraft(draft, baseline);
  const focused = draft.cards.find((card) => card.id === focusId) ?? null;
  const preview = focused ?? draft.cards[0];

  function setFocus(id: string | null) {
    const next = new URLSearchParams(params.toString());

    if (id) {
      next.set("card", id);
    } else {
      next.delete("card");
    }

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
    setFocus(card.id);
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
        (card) => card.term.trim() !== "" || card.definition.trim() !== "",
      );
      return {
        ...current,
        withExamples: current.withExamples || importedHasExamples,
        cards: [...nonEmptyExisting, ...newCards],
      };
    });
    setError(null);
    setFocus(null);
  }

  function deleteCard(id: string) {
    setDraft((current) => {
      const cards = current.cards.filter((card) => card.id !== id);
      return { ...current, cards: cards.length > 0 ? cards : [blankCard()] };
    });

    if (focusId === id) {
      setFocus(null);
    }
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
        cards: draft.cards.map((card) => ({
          term: card.term,
          definition: card.definition,
          ...(draft.withExamples
            ? {
                termExample: card.termExample ?? "",
                definitionExample: card.definitionExample ?? "",
              }
            : {}),
        })),
      });

      if (!result.ok) {
        setError({ code: result.error, card: result.card });
        return;
      }

      const cards =
        result.cards.length > 0
          ? result.cards.map((card) => ({
              id: card.id,
              term: card.term,
              definition: card.definition,
              termExample: card.termExample ?? "",
              definitionExample: card.definitionExample ?? "",
            }))
          : [blankCard()];
      const next = { ...draft, title: draft.title.trim(), description: draft.description.trim(), cards };
      setDraft(next);
      setBaseline(next);
      setFocus(null);

      if (props.mode === "create") {
        router.push(result.href);
      } else {
        router.refresh();
      }
    });
  }

  const eyebrow = focused ? t("cardEyebrow") : props.mode === "create" ? t("createEyebrow") : t("editEyebrow");
  const heading = focused ? t("cardTitle") : props.mode === "create" ? t("createTitle") : t("editTitle");

  return (
    <div className="xl:grid xl:grid-cols-[minmax(0,1fr)_280px] xl:items-start xl:gap-6">
      <div>
        <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="mb-1.5 font-mono text-[11px] tracking-wider text-faint uppercase">{eyebrow}</p>
            <h1 className="text-[34px] leading-tight font-bold tracking-tight lg:text-[28px] lg:font-semibold">
              {heading}
            </h1>
            {focused ? (
              <button
                type="button"
                onClick={() => setFocus(null)}
                className="mt-2 text-sm text-muted hover:text-ink"
              >
                {t("backToSet")}
              </button>
            ) : (
              <p className="mt-2 max-w-xl text-sm text-muted">{t("createBody")}</p>
            )}
          </div>
          <div className="flex flex-wrap gap-2">
            {props.mode === "edit" && props.courseId ? (
              <button
                type="button"
                disabled={pending}
                onClick={() => {
                  if (!window.confirm(t("confirmDeleteSet", { title: draft.title || props.title }))) {
                    return;
                  }
                  startTransition(async () => {
                    const res = await deleteSet(props.courseId as Id<"courses">);
                    if (res.ok) {
                      router.push("/dashboard/library");
                      router.refresh();
                    }
                  });
                }}
                className="inline-flex h-9 items-center gap-1.5 rounded-md border border-line bg-surface px-3 text-sm font-medium text-muted hover:border-rose/40 hover:bg-rose/10 hover:text-rose disabled:opacity-50"
              >
                <Trash2 className="h-3.5 w-3.5" />
                {t("deleteSet")}
              </button>
            ) : null}
            {props.permalink ? (
              <a
                href={props.permalink}
                className="inline-flex h-9 items-center rounded-md border border-line bg-surface px-3 text-sm font-medium hover:bg-raised"
              >
                {t("viewSet")}
              </a>
            ) : null}
            <Button type="submit" form="set-editor" disabled={pending}>
              {pending ? t("saving") : props.mode === "create" ? t("create") : t("save")}
            </Button>
          </div>
        </div>

        {error ? (
          <p className="mt-4 text-sm text-rose" role="alert">
            {error.code === "card"
              ? t("errors.card", { number: error.card ?? 1 })
              : t(`errors.${error.code}`)}
          </p>
        ) : null}

        <form id="set-editor" className="mt-6 space-y-4" onSubmit={onSubmit}>
          <section className="rounded-xl border border-line bg-surface p-4 sm:p-5">
            <h2 className="font-mono text-[11px] tracking-wider text-faint uppercase">01 · {t("details")}</h2>
            <label className="mt-4 flex flex-col gap-1.5">
              <span className="font-mono text-[11px] tracking-wider text-faint uppercase">{t("title")}</span>
              <input
                value={draft.title}
                onChange={(event) => setDraft((current) => ({ ...current, title: event.target.value }))}
                placeholder={t("titlePlaceholder")}
                required
                className="h-11 text-base font-medium"
              />
            </label>
            <div className="mt-4 grid gap-4 lg:grid-cols-2">
              <label className="flex flex-col gap-1.5">
                <span className="font-mono text-[11px] tracking-wider text-faint uppercase">{t("folder")}</span>
                <select
                  value={draft.folderSlug ?? ""}
                  onChange={(event) =>
                    setDraft((current) => ({
                      ...current,
                      folderSlug: event.target.value || null,
                    }))
                  }
                  className="h-10"
                >
                  <option value="">{t("noFolder")}</option>
                  {flattenFolderTree(props.folders).map((item) => (
                    <option key={item.folder.slug} value={item.folder.slug}>
                      {item.pathLabel}
                    </option>
                  ))}
                </select>
              </label>
              <fieldset>
                <legend className="font-mono text-[11px] tracking-wider text-faint uppercase">
                  {t("languages")}
                </legend>
                <div className="mt-1.5 flex items-center gap-2">
                  <LanguageSelect
                    label={t("from")}
                    value={draft.termLanguage}
                    onChange={(termLanguage) => setDraft((current) => ({ ...current, termLanguage }))}
                  />
                  <button
                    type="button"
                    aria-label={t("swap")}
                    onClick={() =>
                      setDraft((current) => ({
                        ...current,
                        termLanguage: current.definitionLanguage,
                        definitionLanguage: current.termLanguage,
                      }))
                    }
                    className="grid h-10 w-10 shrink-0 place-items-center rounded-md border border-line text-muted hover:text-ink"
                  >
                    <ArrowLeftRight className="h-3.5 w-3.5" />
                  </button>
                  <LanguageSelect
                    label={t("to")}
                    value={draft.definitionLanguage}
                    onChange={(definitionLanguage) =>
                      setDraft((current) => ({ ...current, definitionLanguage }))
                    }
                  />
                </div>
              </fieldset>
            </div>
            <label className="mt-4 flex flex-col gap-1.5">
              <span className="font-mono text-[11px] tracking-wider text-faint uppercase">{t("description")}</span>
              <InactiveTools label={t("format")} image={t("image")} record={t("record")} hint={t("inactive")} />
              <textarea
                value={draft.description}
                onChange={(event) => setDraft((current) => ({ ...current, description: event.target.value }))}
                placeholder={t("descriptionPlaceholder")}
                rows={3}
              />
            </label>
            <div className="mt-4 grid gap-4 sm:grid-cols-2">
              <fieldset>
                <legend className="font-mono text-[11px] tracking-wider text-faint uppercase">{t("visibility")}</legend>
                <div className="mt-1.5 flex gap-2">
                  {(["private", "public"] as const).map((value) => (
                    <button
                      key={value}
                      type="button"
                      aria-pressed={draft.visibility === value}
                      onClick={() => setDraft((current) => ({ ...current, visibility: value }))}
                      className={cn(
                        "h-8 rounded-full border px-3 text-[13px] font-medium",
                        draft.visibility === value
                          ? "border-transparent bg-ink text-bg"
                          : "border-line text-muted hover:text-ink",
                      )}
                    >
                      {t(value)}
                    </button>
                  ))}
                </div>
              </fieldset>
              <fieldset>
                <legend className="font-mono text-[11px] tracking-wider text-faint uppercase">{t("cardFormat")}</legend>
                <div className="mt-1.5 flex flex-wrap gap-2">
                  <button
                    type="button"
                    aria-pressed={!draft.withExamples}
                    onClick={() => setDraft((current) => ({ ...current, withExamples: false }))}
                    className={cn(
                      "h-8 rounded-full border px-3 text-[13px] font-medium",
                      !draft.withExamples
                        ? "border-transparent bg-ink text-bg"
                        : "border-line text-muted hover:text-ink",
                    )}
                  >
                    {t("formatSimple")}
                  </button>
                  <button
                    type="button"
                    aria-pressed={draft.withExamples}
                    onClick={() => setDraft((current) => ({ ...current, withExamples: true }))}
                    className={cn(
                      "h-8 rounded-full border px-3 text-[13px] font-medium",
                      draft.withExamples
                        ? "border-transparent bg-ink text-bg"
                        : "border-line text-muted hover:text-ink",
                    )}
                  >
                    {t("formatExamples")}
                  </button>
                </div>
              </fieldset>
            </div>
          </section>

          <section className="rounded-xl border border-line bg-surface p-4 sm:p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-mono text-[11px] tracking-wider text-faint uppercase">
                02 · {t("cards")} · {draft.cards.length}
              </h2>
              <button
                type="button"
                onClick={() => setImportOpen(true)}
                className="inline-flex h-8 items-center rounded-full border border-line bg-bg px-3 text-xs font-medium text-ink transition-colors hover:border-cyan hover:text-cyan"
              >
                {t("importButton")}
              </button>
            </div>
            <DragDropProvider
              onDragEnd={(event) => {
                setDraft((current) => ({ ...current, cards: move(current.cards, event) }));
              }}
            >
              <ul className="mt-4 space-y-3">
                {draft.cards.map((card, index) => (
                  <CardRow
                    key={card.id}
                    card={card}
                    index={index}
                    withExamples={draft.withExamples}
                    focused={focused?.id === card.id}
                    collapsed={Boolean(focused) && focused?.id !== card.id}
                    invalid={error?.code === "card" && error.card === index + 1}
                    onFocus={() => setFocus(card.id)}
                    onChange={(patch) => updateCard(card.id, patch)}
                    onDelete={() => deleteCard(card.id)}
                  />
                ))}
              </ul>
            </DragDropProvider>
            <button
              type="button"
              onClick={addCard}
              className="mt-3 flex h-11 w-full items-center justify-center rounded-lg border border-dashed border-line text-sm text-muted hover:text-ink"
            >
              {t("addCard")}
            </button>
          </section>
        </form>

        {dirty ? (
          <div className="sticky bottom-20 z-10 mt-4 flex items-center justify-between gap-3 rounded-xl border border-line bg-surface px-4 py-3 shadow-lg lg:bottom-4">
            <p className="text-sm text-muted">{t("unsaved")}</p>
            <div className="flex gap-2">
              <Button
                type="button"
                variant="ghost"
                onClick={() => {
                  setDraft(baseline);
                  setError(null);
                }}
              >
                {t("discard")}
              </Button>
              <Button type="submit" form="set-editor" disabled={pending}>
                {pending ? t("saving") : t("save")}
              </Button>
            </div>
          </div>
        ) : null}
      </div>

      <aside className="mt-6 hidden xl:block">
        <div className="sticky top-24 rounded-xl border border-line bg-surface p-5">
          <p className="font-mono text-[11px] tracking-wider text-faint uppercase">{t("preview")}</p>
          <p className="mt-2 font-mono text-[11px] text-faint">
            {common(`language.${draft.termLanguage}`)} → {common(`language.${draft.definitionLanguage}`)}
          </p>
          <p className="mt-6 text-2xl font-semibold tracking-tight">{preview?.term || "—"}</p>
          {draft.withExamples && preview?.termExample ? (
            <p className="mt-1.5 text-sm italic text-muted">{preview.termExample}</p>
          ) : null}
          <p className="mt-3 text-sm text-muted">{preview?.definition || t("definition")}</p>
          {draft.withExamples && preview?.definitionExample ? (
            <p className="mt-1 text-xs italic text-faint">{preview.definitionExample}</p>
          ) : null}
        </div>
      </aside>

      <ImportModal
        open={importOpen}
        withExamples={draft.withExamples}
        onClose={() => setImportOpen(false)}
        onImport={importCards}
      />
    </div>
  );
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
    withExamples,
    cards:
      props.cards.length > 0
        ? props.cards.map((card) => ({
            ...card,
            termExample: card.termExample ?? "",
            definitionExample: card.definitionExample ?? "",
          }))
        : [blankCard()],
  };
}

function LanguageSelect({
  label,
  value,
  onChange,
}: {
  label: string;
  value: Language;
  onChange: (value: Language) => void;
}) {
  const common = useTranslations("Common");

  return (
    <label className="min-w-0 flex-1">
      <span className="sr-only">{label}</span>
      <select
        aria-label={label}
        value={value}
        onChange={(event) => onChange(event.target.value as Language)}
        className="h-10"
      >
        {languages.map((language) => (
          <option key={language} value={language}>
            {common(`language.${language}`)}
          </option>
        ))}
      </select>
    </label>
  );
}

function InactiveTools({
  label,
  image,
  record,
  hint,
}: {
  label: string;
  image: string;
  record: string;
  hint: string;
}) {
  const tools = [
    { icon: <Bold className="h-3.5 w-3.5" />, name: label },
    { icon: <Italic className="h-3.5 w-3.5" />, name: label },
    { icon: <List className="h-3.5 w-3.5" />, name: label },
    { icon: <Code className="h-3.5 w-3.5" />, name: label },
    { icon: <ImageIcon className="h-3.5 w-3.5" />, name: image },
    { icon: <Mic className="h-3.5 w-3.5" />, name: record },
  ];

  return (
    <div className="mt-1.5 flex gap-1">
      {tools.map((tool, index) => (
        <button
          key={index}
          type="button"
          disabled
          aria-label={tool.name}
          title={hint}
          className="grid h-7 w-7 place-items-center rounded-md text-faint disabled:cursor-not-allowed"
        >
          {tool.icon}
        </button>
      ))}
    </div>
  );
}

function CardRow({
  card,
  index,
  withExamples,
  focused,
  collapsed,
  invalid,
  onFocus,
  onChange,
  onDelete,
}: {
  card: EditorCardDraft;
  index: number;
  withExamples: boolean;
  focused: boolean;
  collapsed: boolean;
  invalid: boolean;
  onFocus: () => void;
  onChange: (patch: Partial<EditorCardDraft>) => void;
  onDelete: () => void;
}) {
  const t = useTranslations("EditorPage");
  const { ref, handleRef } = useSortable({ id: card.id, index });
  const number = String(index + 1).padStart(2, "0");

  return (
    <li
      ref={ref}
      className={cn(
        "rounded-lg border bg-bg",
        invalid ? "border-rose" : focused ? "border-cyan" : "border-line",
      )}
    >
      {collapsed ? (
        <div className="flex items-center gap-2 px-3 py-2">
          <button
            type="button"
            ref={handleRef}
            aria-label={t("reorder")}
            className="grid h-8 w-8 shrink-0 place-items-center text-faint"
          >
            <GripVertical className="h-3.5 w-3.5" />
          </button>
          <button type="button" onClick={onFocus} className="flex min-w-0 flex-1 items-center gap-3 text-left">
            <span className="font-mono text-[11px] text-faint">{number}</span>
            <span className="truncate text-sm">{card.term || t("emptyCard")}</span>
            <span className="truncate text-sm text-muted">{card.definition}</span>
          </button>
        </div>
      ) : (
        <div className="p-3 sm:p-4">
          <div className="mb-3 flex items-center gap-2">
            <button
              type="button"
              onClick={onFocus}
              className="font-mono text-[11px] text-faint hover:text-ink"
            >
              {number}
            </button>
            <div className="ml-auto flex items-center gap-1">
              <button
                type="button"
                ref={handleRef}
                aria-label={t("reorder")}
                className="grid h-8 w-8 place-items-center rounded-md text-faint hover:text-ink"
              >
                <GripVertical className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                aria-label={t("deleteCard")}
                onClick={onDelete}
                className="grid h-8 w-8 place-items-center rounded-md text-faint hover:text-rose"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
          <div className="grid gap-3 lg:grid-cols-2">
            <div className="space-y-3">
              <CardField
                label={t("term")}
                value={card.term}
                onChange={(term) => onChange({ term })}
                format={t("format")}
                image={t("image")}
                record={t("record")}
                hint={t("inactive")}
              />
              {withExamples ? (
                <label className="flex flex-col gap-1.5">
                  <span className="font-mono text-[11px] tracking-wider text-faint uppercase">
                    {t("termExample")}
                  </span>
                  <textarea
                    value={card.termExample ?? ""}
                    onChange={(event) => onChange({ termExample: event.target.value })}
                    placeholder={t("examplePlaceholder")}
                    rows={2}
                    className="italic"
                  />
                </label>
              ) : null}
            </div>
            <div className="space-y-3">
              <CardField
                label={t("definition")}
                value={card.definition}
                onChange={(definition) => onChange({ definition })}
                format={t("format")}
                image={t("image")}
                record={t("record")}
                hint={t("inactive")}
              />
              {withExamples ? (
                <label className="flex flex-col gap-1.5">
                  <span className="font-mono text-[11px] tracking-wider text-faint uppercase">
                    {t("definitionExample")}
                  </span>
                  <textarea
                    value={card.definitionExample ?? ""}
                    onChange={(event) => onChange({ definitionExample: event.target.value })}
                    placeholder={t("examplePlaceholder")}
                    rows={2}
                    className="italic"
                  />
                </label>
              ) : null}
            </div>
          </div>
        </div>
      )}
    </li>
  );
}

function CardField({
  label,
  value,
  onChange,
  format,
  image,
  record,
  hint,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  format: string;
  image: string;
  record: string;
  hint: string;
}) {
  return (
    <label className="flex flex-col gap-1.5">
      <span className="font-mono text-[11px] tracking-wider text-faint uppercase">{label}</span>
      <InactiveTools label={format} image={image} record={record} hint={hint} />
      <textarea value={value} onChange={(event) => onChange(event.target.value)} rows={3} />
    </label>
  );
}
