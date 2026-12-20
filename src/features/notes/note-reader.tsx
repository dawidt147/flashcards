"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { Headphones, Pencil, Trash2 } from "lucide-react";
import { deleteUserNote, markNoteRead } from "@/lib/actions/notes";
import { speak } from "@/lib/actions/speach";
import { Button } from "@/components/ui/button";
import type { Language } from "@/types/interfaces";

type Paragraph = {
  primary: string;
  secondary: string;
};

export function NoteReader({
  noteId,
  title,
  titleSecondary,
  primaryLanguage,
  secondaryLanguage,
  paragraphs,
  readAt,
  editHref,
}: {
  noteId: string;
  title: string;
  titleSecondary: string;
  primaryLanguage: Language;
  secondaryLanguage: Language;
  paragraphs: Paragraph[];
  readAt: number | null;
  editHref: string;
}) {
  const t = useTranslations("NotePage");
  const languages = useTranslations("Common");
  const router = useRouter();
  const [view, setView] = useState<"both" | "primary" | "secondary">("both");
  const [swapped, setSwapped] = useState(false);
  const [read, setRead] = useState(readAt !== null);
  const [deleting, startDelete] = useTransition();
  const left: "primary" | "secondary" = swapped ? "secondary" : "primary";
  const right: "primary" | "secondary" = swapped ? "primary" : "secondary";
  const languageOf = (side: "primary" | "secondary") => (side === "primary" ? primaryLanguage : secondaryLanguage);
  const textOf = (paragraph: Paragraph, side: "primary" | "secondary") =>
    side === "primary" ? paragraph.primary : paragraph.secondary;
  const words = paragraphs.reduce((sum, paragraph) => {
    const text = [view !== "secondary" ? paragraph.primary : "", view !== "primary" ? paragraph.secondary : ""]
      .join(" ")
      .trim();
    return sum + (text ? text.split(/\s+/).length : 0);
  }, 0);

  function listen() {
    const side = view === "secondary" ? "secondary" : "primary";
    const text = [side === "primary" ? title : titleSecondary, ...paragraphs.map((paragraph) => textOf(paragraph, side))]
      .filter(Boolean)
      .join(". ");
    if (!text) {
      return;
    }
    try {
      speak(text, languageOf(side));
    } catch {
      // Speech is optional.
    }
  }

  async function toggleRead() {
    const next = !read;
    setRead(next);
    const result = await markNoteRead(noteId, next);
    if (!result.ok) {
      setRead(!next);
    }
  }

  return (
    <div className="mx-auto grid w-full max-w-5xl gap-8 xl:grid-cols-[minmax(0,1fr)_260px]">
      <article>
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex rounded-lg bg-raised p-0.5 text-xs font-medium" role="tablist">
            {(["both", "primary", "secondary"] as const).map((item) => (
              <button
                key={item}
                type="button"
                role="tab"
                aria-selected={view === item}
                onClick={() => setView(item)}
                className={`h-8 rounded-md px-3 ${view === item ? "bg-surface text-ink" : "text-muted"}`}
              >
                {item === "both"
                  ? t("both")
                  : languages(`language.${item === "primary" ? primaryLanguage : secondaryLanguage}`)}
              </button>
            ))}
          </div>
          <button type="button" onClick={() => setSwapped((value) => !value)} className="text-sm text-muted hover:text-ink">
            {t("swap")}
          </button>
          <button type="button" onClick={listen} className="inline-flex h-9 items-center gap-2 rounded-md border border-line px-3 text-sm hover:bg-raised">
            <Headphones className="h-3.5 w-3.5 text-cyan" />
            {t("listen")}
          </button>
          <a href={editHref} className="inline-flex h-9 items-center gap-2 rounded-md border border-line px-3 text-sm hover:bg-raised">
            <Pencil className="h-3.5 w-3.5" />
            {t("edit")}
          </a>
          <button
            type="button"
            disabled={deleting}
            onClick={() => {
              if (!window.confirm(t("confirmDeleteNote", { title }))) {
                return;
              }
              startDelete(async () => {
                const res = await deleteUserNote(noteId);
                if (res.ok) {
                  router.push("/dashboard/library?tab=notes");
                  router.refresh();
                }
              });
            }}
            className="inline-flex h-9 items-center gap-2 rounded-md border border-line px-3 text-sm text-muted hover:border-rose/40 hover:bg-rose/10 hover:text-rose disabled:opacity-50"
          >
            <Trash2 className="h-3.5 w-3.5" />
            {deleting ? t("deleting") : t("deleteNote")}
          </button>
        </div>
        <p className="mt-6 font-mono text-[11px] text-faint">
          {languages(`language.${languageOf(left)}`)}
          {view === "both" ? ` → ${languages(`language.${languageOf(right)}`)}` : ""}
          {" · "}
          {t("words", { count: words })}
        </p>
        <h1 className="mt-2 text-4xl font-semibold tracking-tight">{left === "primary" ? title : titleSecondary || title}</h1>
        {view === "both" && (right === "primary" ? title : titleSecondary) ? (
          <p className="mt-2 text-xl text-muted">{right === "primary" ? title : titleSecondary}</p>
        ) : null}
        <div className="mt-8 space-y-8">
          {paragraphs.length === 0 ? <p className="text-muted">{t("emptyBody")}</p> : null}
          {paragraphs.map((paragraph, index) =>
            view === "both" ? (
              <div key={index} className="grid gap-6 sm:grid-cols-2">
                <p className="text-[17px] leading-relaxed">{textOf(paragraph, left) || "—"}</p>
                <p className="text-[17px] leading-relaxed text-muted">{textOf(paragraph, right) || "—"}</p>
              </div>
            ) : (
              <p key={index} className="text-[17px] leading-relaxed">
                {textOf(paragraph, view) || "—"}
              </p>
            ),
          )}
        </div>
        <section className="mt-12 rounded-2xl border border-line bg-surface p-6">
          <p className="font-semibold">{t("endTitle")}</p>
          <p className="mt-1 text-sm text-muted">{t("endBody")}</p>
          <Button variant={read ? "secondary" : "primary"} className="mt-4" onClick={toggleRead}>
            {read ? t("read") : t("markRead")}
          </Button>
        </section>
      </article>
      <aside className="hidden xl:block">
        <section className="rounded-xl border border-line bg-surface p-4">
          <h2 className="text-[15px] font-semibold">{t("languages")}</h2>
          <ul className="mt-3 space-y-2 text-sm">
            <li>{languages(`language.${primaryLanguage}`)}</li>
            <li className="text-muted">{languages(`language.${secondaryLanguage}`)}</li>
          </ul>
        </section>
      </aside>
    </div>
  );
}
