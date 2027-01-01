"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { Headphones, Pencil, Trash2 } from "lucide-react";
import { deleteUserNote, markNoteRead } from "@/lib/actions/notes";
import { speak } from "@/lib/actions/speach";
import { Button } from "@/components/ui/button";
import { CodeBlock } from "@/features/notes/code-block";
import type { NoteParagraph } from "@/lib/convex/notes";
import type { Language } from "@/types/interfaces";

function looksLikeCodeBlock(block: string): boolean {
  const trimmed = block.trim();
  if (!trimmed) return false;
  if (trimmed.startsWith("```")) return true;
  if (!trimmed.includes("\n")) return false;
  return /^(import |export |const |let |var |type |interface |function |class |declare |return |assert\.|\/\/)/m.test(
    trimmed,
  );
}

function LegacyParagraphContent({ text, muted = false }: { text: string; muted?: boolean }) {
  if (!text.trim()) {
    return (
      <p className={muted ? "text-[17px] leading-relaxed text-muted" : "text-[17px] leading-relaxed"}>
        —
      </p>
    );
  }
  const chunks = text.split(/\n{2,}/);
  return (
    <div className="space-y-3">
      {chunks.map((chunk, i) =>
        looksLikeCodeBlock(chunk) ? (
          <CodeBlock key={i} code={chunk} language="typescript" />
        ) : (
          <p
            key={i}
            className={`whitespace-pre-wrap text-[17px] leading-relaxed ${muted ? "text-muted" : ""}`}
          >
            {chunk}
          </p>
        ),
      )}
    </div>
  );
}

export function NoteReader({
  noteId,
  title,
  titleSecondary,
  primaryLanguage,
  secondaryLanguage,
  folderTitle,
  tags = [],
  paragraphs,
  readAt,
  editHref,
}: {
  noteId: string;
  title: string;
  titleSecondary: string;
  primaryLanguage: Language;
  secondaryLanguage: Language;
  folderTitle?: string | null;
  tags?: string[];
  paragraphs: NoteParagraph[];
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
  const languageOf = (side: "primary" | "secondary") =>
    side === "primary" ? primaryLanguage : secondaryLanguage;
  const textOf = (paragraph: NoteParagraph, side: "primary" | "secondary") =>
    side === "primary" ? paragraph.primary : paragraph.secondary;

  const words = paragraphs.reduce((sum, paragraph) => {
    const type = paragraph.type ?? "paragraph";
    if (type === "code" || type === "image") return sum;
    const text = [
      view !== "secondary" ? paragraph.primary : "",
      view !== "primary" ? paragraph.secondary : "",
    ]
      .join(" ")
      .trim();
    return sum + (text ? text.split(/\s+/).length : 0);
  }, 0);

  function listen() {
    const side = view === "secondary" ? "secondary" : "primary";
    const text = [
      side === "primary" ? title : titleSecondary,
      ...paragraphs
        .filter((p) => (p.type ?? "paragraph") !== "code" && (p.type ?? "paragraph") !== "image")
        .map((paragraph) => textOf(paragraph, side)),
    ]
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
      <article className="min-w-0">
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
          <button
            type="button"
            onClick={() => setSwapped((value) => !value)}
            className="text-sm text-muted hover:text-ink"
          >
            {t("swap")}
          </button>
          <button
            type="button"
            onClick={listen}
            className="inline-flex h-9 items-center gap-2 rounded-md border border-line px-3 text-sm hover:bg-raised"
          >
            <Headphones className="h-3.5 w-3.5 text-cyan" />
            {t("listen")}
          </button>
          <a
            href={editHref}
            className="inline-flex h-9 items-center gap-2 rounded-md border border-line px-3 text-sm hover:bg-raised"
          >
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

        <div className="mt-6 flex flex-wrap items-center gap-2">
          <p className="font-mono text-[11px] text-faint">
            {languages(`language.${languageOf(left)}`)}
            {view === "both" ? ` → ${languages(`language.${languageOf(right)}`)}` : ""}
            {" · "}
            {t("words", { count: words })}
          </p>
          {folderTitle ? (
            <span className="rounded-md border border-line bg-surface px-2 py-0.5 font-mono text-[11px] text-muted">
              {folderTitle}
            </span>
          ) : null}
          {tags.map((tag) => (
            <span
              key={tag}
              className="rounded-md bg-raised px-2 py-0.5 font-mono text-[11px] text-muted"
            >
              #{tag}
            </span>
          ))}
        </div>

        <h1 className="mt-2 text-4xl font-semibold tracking-tight">
          {left === "primary" ? title : titleSecondary || title}
        </h1>
        {view === "both" && (right === "primary" ? title : titleSecondary) ? (
          <p className="mt-2 text-xl text-muted">
            {right === "primary" ? title : titleSecondary}
          </p>
        ) : null}

        <div className="mt-8 space-y-6">
          {paragraphs.length === 0 ? <p className="text-muted">{t("emptyBody")}</p> : null}
          {paragraphs.map((block, index) => {
            const type = block.type ?? "paragraph";

            if (type === "code") {
              return (
                <CodeBlock
                  key={index}
                  code={block.primary}
                  language={block.language ?? "typescript"}
                />
              );
            }

            if (type === "image" && block.imageUrl) {
              return (
                <figure
                  key={index}
                  className="overflow-hidden rounded-xl border border-line bg-surface"
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={block.imageUrl}
                    alt={block.primary || title}
                    className="max-h-[460px] w-full object-contain bg-bg/60"
                  />
                  {block.primary || block.imageCredit ? (
                    <figcaption className="flex flex-wrap items-center justify-between gap-2 border-t border-line px-4 py-2.5 text-xs text-muted">
                      <span>{block.primary}</span>
                      {block.imageCredit ? (
                        <span className="font-mono text-[10px] text-faint">{block.imageCredit}</span>
                      ) : null}
                    </figcaption>
                  ) : null}
                </figure>
              );
            }

            if (type === "heading") {
              return view === "both" ? (
                <div key={index} className="grid gap-6 pt-2 sm:grid-cols-2">
                  <h2 className="text-2xl font-semibold tracking-tight">
                    {textOf(block, left) || "—"}
                  </h2>
                  <h2 className="text-2xl font-semibold tracking-tight text-muted">
                    {textOf(block, right) || "—"}
                  </h2>
                </div>
              ) : (
                <h2 key={index} className="pt-2 text-2xl font-semibold tracking-tight">
                  {textOf(block, view) || "—"}
                </h2>
              );
            }

            if (type === "quote") {
              return view === "both" ? (
                <div key={index} className="grid gap-6 sm:grid-cols-2">
                  <blockquote className="border-l-2 border-cyan/60 pl-4 whitespace-pre-wrap text-[16px] italic leading-relaxed text-ink/90">
                    {textOf(block, left) || "—"}
                  </blockquote>
                  <blockquote className="border-l-2 border-violet/60 pl-4 whitespace-pre-wrap text-[16px] italic leading-relaxed text-muted">
                    {textOf(block, right) || "—"}
                  </blockquote>
                </div>
              ) : (
                <blockquote
                  key={index}
                  className="border-l-2 border-cyan/60 pl-4 whitespace-pre-wrap text-[16px] italic leading-relaxed text-ink/90"
                >
                  {textOf(block, view) || "—"}
                </blockquote>
              );
            }

            return view === "both" ? (
              <div key={index} className="grid gap-6 sm:grid-cols-2">
                <LegacyParagraphContent text={textOf(block, left)} />
                <LegacyParagraphContent text={textOf(block, right)} muted />
              </div>
            ) : (
              <LegacyParagraphContent key={index} text={textOf(block, view)} />
            );
          })}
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
