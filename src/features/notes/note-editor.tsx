"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { Headphones, Plus, Trash2 } from "lucide-react";
import { deleteUserNote, saveUserNote } from "@/lib/actions/notes";
import { speak } from "@/lib/actions/speach";
import { Button } from "@/components/ui/button";
import type { Language } from "@/types/interfaces";

type Paragraph = {
  key: string;
  primary: string;
  secondary: string;
};

export function NoteEditor({
  noteId,
  title,
  titleSecondary,
  primaryLanguage,
  secondaryLanguage,
  paragraphs,
}: {
  noteId?: string;
  title: string;
  titleSecondary: string;
  primaryLanguage: Language;
  secondaryLanguage: Language;
  paragraphs: Array<{ primary: string; secondary: string }>;
}) {
  const t = useTranslations("NotePage");
  const languages = useTranslations("Common");
  const router = useRouter();
  const [draftTitle, setDraftTitle] = useState(title);
  const [draftTitleSecondary, setDraftTitleSecondary] = useState(titleSecondary);
  const [primary, setPrimary] = useState<Language>(primaryLanguage);
  const [secondary, setSecondary] = useState<Language>(secondaryLanguage);
  const [rows, setRows] = useState<Paragraph[]>(() =>
    (paragraphs.length > 0 ? paragraphs : [{ primary: "", secondary: "" }]).map((paragraph, index) => ({
      ...paragraph,
      key: `row-${index}`,
    })),
  );
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [pending, setPending] = useState(false);

  function updateRow(key: string, field: "primary" | "secondary", value: string) {
    setSaved(false);
    setRows((current) => current.map((row) => (row.key === key ? { ...row, [field]: value } : row)));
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
      paragraphs: rows.map(({ primary, secondary }) => ({ primary, secondary })),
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

  return (
    <form onSubmit={onSubmit} className="mx-auto w-full max-w-2xl">
      <div className="flex items-center justify-between gap-3">
        <p className="font-mono text-[11px] tracking-wider text-faint uppercase">{t("editorEyebrow")}</p>
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => {
              const text = [draftTitle, ...rows.map((row) => row.primary)].filter(Boolean).join(". ");
              if (!text) {
                return;
              }
              try {
                speak(text, primary);
              } catch {
                // Speech is optional.
              }
            }}
            className="inline-flex items-center gap-1 text-sm text-muted hover:text-ink"
          >
            <Headphones className="h-3.5 w-3.5 text-cyan" />
            {t("listen")}
          </button>
          <span className="font-mono text-[11px] text-faint">{saved ? t("saved") : t("unsaved")}</span>
        </div>
      </div>
      <label className="mt-4 flex flex-col gap-1.5">
        <span className="text-sm text-muted">{t("titleLabel", { language: languages(`language.${primary}`) })}</span>
        <input
          value={draftTitle}
          onChange={(event) => {
            setSaved(false);
            setDraftTitle(event.target.value);
          }}
          placeholder={t("titlePlaceholder")}
          className="!h-12 !rounded-xl !text-lg"
        />
      </label>
      <label className="mt-3 flex flex-col gap-1.5">
        <span className="text-sm text-muted">{t("titleLabel", { language: languages(`language.${secondary}`) })}</span>
        <input
          value={draftTitleSecondary}
          onChange={(event) => {
            setSaved(false);
            setDraftTitleSecondary(event.target.value);
          }}
          placeholder={t("titleSecondaryPlaceholder")}
          className="!rounded-xl"
        />
      </label>
      <div className="mt-4 grid grid-cols-2 gap-3">
        <label className="flex flex-col gap-1.5">
          <span className="text-sm text-muted">{t("writeIn")}</span>
          <select
            value={primary}
            onChange={(event) => {
              setSaved(false);
              setPrimary(event.target.value as Language);
            }}
          >
            <option value="english">{languages("language.english")}</option>
            <option value="polish">{languages("language.polish")}</option>
          </select>
        </label>
        <label className="flex flex-col gap-1.5">
          <span className="text-sm text-muted">{t("alsoIn")}</span>
          <select
            value={secondary}
            onChange={(event) => {
              setSaved(false);
              setSecondary(event.target.value as Language);
            }}
          >
            <option value="english">{languages("language.english")}</option>
            <option value="polish">{languages("language.polish")}</option>
          </select>
        </label>
      </div>
      <div className="mt-5 space-y-3">
        {rows.map((row, index) => (
          <article key={row.key} className="rounded-2xl border border-line bg-surface p-4">
            <div className="mb-3 flex items-center justify-between">
              <span className="font-mono text-[11px] text-faint">{index + 1}</span>
              {rows.length > 1 ? (
                <button
                  type="button"
                  onClick={() => {
                    setSaved(false);
                    setRows((current) => current.filter((item) => item.key !== row.key));
                  }}
                  className="inline-flex items-center gap-1 text-sm text-muted hover:text-ink"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  {t("remove")}
                </button>
              ) : null}
            </div>
            <label className="flex flex-col gap-1.5">
              <span className="font-mono text-[10px] tracking-wider text-faint uppercase">
                {languages(`language.${primary}`)}
              </span>
              <textarea
                value={row.primary}
                onChange={(event) => updateRow(row.key, "primary", event.target.value)}
                placeholder={t("primaryPlaceholder")}
                className="!min-h-24 !rounded-xl"
              />
            </label>
            <label className="mt-3 flex flex-col gap-1.5">
              <span className="font-mono text-[10px] tracking-wider text-faint uppercase">
                {languages(`language.${secondary}`)}
              </span>
              <textarea
                value={row.secondary}
                onChange={(event) => updateRow(row.key, "secondary", event.target.value)}
                placeholder={t("secondaryPlaceholder")}
                className="!min-h-24 !rounded-xl"
              />
            </label>
          </article>
        ))}
      </div>
      <button
        type="button"
        onClick={() => {
          setSaved(false);
          setRows((current) => [...current, { key: crypto.randomUUID(), primary: "", secondary: "" }]);
        }}
        className="mt-3 flex h-11 w-full items-center justify-center gap-2 rounded-xl border border-dashed border-line text-sm text-muted hover:text-ink"
      >
        <Plus className="h-3.5 w-3.5" />
        {t("addParagraph")}
      </button>
      {error ? <p className="mt-3 text-sm text-rose">{error}</p> : null}
      <div className="mt-4 flex items-center justify-between gap-3">
        {noteId ? (
          <button
            type="button"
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
            className="inline-flex h-9 items-center gap-1.5 rounded-md border border-line px-3 text-sm font-medium text-muted hover:border-rose/40 hover:bg-rose/10 hover:text-rose disabled:opacity-50"
          >
            <Trash2 className="h-3.5 w-3.5" />
            {t("deleteNote")}
          </button>
        ) : (
          <span />
        )}
        <Button type="submit" disabled={pending}>
          {pending ? t("saving") : t("save")}
        </Button>
      </div>
    </form>
  );
}
