"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Play, Search } from "lucide-react";
import { useTranslations } from "next-intl";

export type SearchCard = {
  id: string;
  term: string;
  definition: string;
};

export type SearchSet = {
  id: string;
  title: string;
  description: string;
  href: string;
  termCount: number;
  folderTitle: string | null;
  cards: SearchCard[];
};

function normalize(value: string) {
  return value.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
}

function Highlight({ text, query }: { text: string; query: string }) {
  const needle = normalize(query.trim());
  if (!needle) {
    return text;
  }

  const folded = normalize(text);
  const parts: Array<string | { mark: string; key: number }> = [];
  let cursor = 0;
  let found = folded.indexOf(needle);

  while (found !== -1) {
    parts.push(text.slice(cursor, found));
    parts.push({ mark: text.slice(found, found + needle.length), key: found });
    cursor = found + needle.length;
    found = folded.indexOf(needle, cursor);
  }

  parts.push(text.slice(cursor));

  return (
    <>
      {parts.map((part, index) =>
        typeof part === "string" ? (
          part
        ) : (
          <mark key={`${part.key}-${index}`} className="bg-cyan/20 text-ink">
            {part.mark}
          </mark>
        ),
      )}
    </>
  );
}

export function SearchScreen({ sets }: { sets: SearchSet[] }) {
  const t = useTranslations("SearchPage");
  const params = useSearchParams();
  const router = useRouter();
  const query = params.get("q") ?? "";
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [folder, setFolder] = useState<string | null>(null);
  const needle = normalize(query.trim());
  const folders = useMemo(
    () => [...new Set(sets.map((set) => set.folderTitle).filter((title): title is string => Boolean(title)))],
    [sets],
  );
  const scoped = folder ? sets.filter((set) => set.folderTitle === folder) : sets;

  const matchedSets = useMemo(
    () =>
      needle
        ? scoped.filter((set) => normalize(`${set.title} ${set.description}`).includes(needle))
        : [],
    [needle, scoped],
  );
  const matchedCards = useMemo(
    () =>
      needle
        ? scoped.flatMap((set) =>
            set.cards
              .filter((card) => normalize(`${card.term} ${card.definition}`).includes(needle))
              .map((card) => ({ ...card, set })),
          )
        : [],
    [needle, scoped],
  );

  const selected =
    sets.find((set) => set.id === selectedId) ??
    matchedSets[0] ??
    matchedCards[0]?.set ??
    null;

  function updateQuery(value: string) {
    const next = new URLSearchParams(params.toString());
    if (value) {
      next.set("q", value);
    } else {
      next.delete("q");
    }
    const search = next.toString();
    router.replace(search ? `/dashboard/search?${search}` : "/dashboard/search", { scroll: false });
  }

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const field = document.getElementById("search-q");
      if (event.key === "/" && document.activeElement !== field) {
        event.preventDefault();
        field?.focus();
      }
      if (event.key === "Escape" && document.activeElement === field) {
        updateQuery("");
      }
    };

    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  return (
    <div className="lg:grid lg:grid-cols-[minmax(0,1fr)_18rem] lg:items-start lg:gap-6">
      <div>
        <label className="relative block">
          <span className="sr-only">{t("label")}</span>
          <Search className="pointer-events-none absolute top-1/2 left-4 h-4 w-4 -translate-y-1/2 text-faint" />
          <input
            id="search-q"
            type="search"
            value={query}
            onChange={(event) => updateQuery(event.target.value)}
            placeholder={t("placeholder")}
            aria-label={t("label")}
            autoFocus
            className="!h-14 !rounded-xl !pr-12 !pl-11 !text-lg"
          />
        </label>
        {folders.length > 0 ? (
          <div className="mt-3 flex flex-wrap gap-1.5">
            {folders.map((title) => {
              const selectedFolder = folder === title;
              return (
                <button
                  key={title}
                  type="button"
                  aria-pressed={selectedFolder}
                  onClick={() => setFolder(selectedFolder ? null : title)}
                  className={
                    selectedFolder
                      ? "h-7 rounded-full border border-mint/50 bg-mint/10 px-2.5 text-xs text-ink"
                      : "h-7 rounded-full border border-line px-2.5 text-xs text-muted hover:text-ink"
                  }
                >
                  {title}
                </button>
              );
            })}
          </div>
        ) : null}
        {!needle ? <p className="mt-4 text-sm text-muted">{t("hint")}</p> : null}
        {needle && matchedSets.length === 0 && matchedCards.length === 0 ? (
          <p className="mt-4 text-sm text-muted">{t("empty", { query: query.trim() })}</p>
        ) : null}

        {matchedSets.length > 0 ? (
          <section className="mt-6">
            <h2 className="font-mono text-[11px] tracking-wider text-faint uppercase">
              {t("sets")} · {matchedSets.length}
            </h2>
            <ul className="mt-2 overflow-hidden rounded-xl border border-line bg-surface">
              {matchedSets.map((set) => (
                <li key={set.id} className="border-b border-line last:border-b-0">
                  <a
                    href={set.href}
                    onMouseEnter={() => setSelectedId(set.id)}
                    onFocus={() => setSelectedId(set.id)}
                    className="block px-4 py-3 hover:bg-raised"
                  >
                    <p className="font-medium tracking-tight">
                      <Highlight text={set.title} query={query} />
                    </p>
                    {set.description ? (
                      <p className="mt-1 line-clamp-2 text-sm text-muted">
                        <Highlight text={set.description} query={query} />
                      </p>
                    ) : null}
                    <p className="mt-2 font-mono text-[11px] text-faint">
                      {t("terms", { count: set.termCount })}
                      {set.folderTitle ? ` · ${set.folderTitle}` : ""}
                    </p>
                  </a>
                </li>
              ))}
            </ul>
          </section>
        ) : null}

        {matchedCards.length > 0 ? (
          <section className="mt-6">
            <h2 className="font-mono text-[11px] tracking-wider text-faint uppercase">
              {t("cards")} · {matchedCards.length}
            </h2>
            <ul className="mt-2 overflow-hidden rounded-xl border border-line bg-surface">
              {matchedCards.map((card) => (
                <li key={card.id} className="border-b border-line last:border-b-0">
                  <a
                    href={`${card.set.href}#${card.id}`}
                    onMouseEnter={() => setSelectedId(card.set.id)}
                    onFocus={() => setSelectedId(card.set.id)}
                    className="block px-4 py-3 hover:bg-raised"
                  >
                    <p className="font-medium tracking-tight">
                      <Highlight text={card.term} query={query} />
                    </p>
                    <p className="mt-1 text-sm text-muted">
                      <Highlight text={card.definition} query={query} />
                    </p>
                    <p className="mt-2 font-mono text-[11px] text-faint">
                      {t("inSet", { set: card.set.title })}
                      {card.set.folderTitle ? ` · ${card.set.folderTitle}` : ""}
                    </p>
                  </a>
                </li>
              ))}
            </ul>
          </section>
        ) : null}
      </div>

      {selected && needle ? (
        <aside className="sticky top-24 mt-6 hidden rounded-xl border border-line bg-surface p-4 lg:mt-0 lg:block">
          {selected.folderTitle ? (
            <p className="font-mono text-[11px] text-faint">{selected.folderTitle}</p>
          ) : null}
          <p className="mt-2 text-lg font-medium tracking-tight">{selected.title}</p>
          {selected.description ? (
            <p className="mt-2 text-sm text-muted">{selected.description}</p>
          ) : null}
          <p className="mt-3 font-mono text-[11px] text-faint">
            {t("terms", { count: selected.termCount })}
          </p>
          <div className="mt-4 flex gap-2">
            <a
              href={`${selected.href}/study`}
              className="inline-flex h-9 items-center gap-2 rounded-md bg-cyan px-3 text-sm font-medium text-onaccent"
            >
              <Play className="h-3.5 w-3.5" />
              {t("study")}
            </a>
            <a
              href={selected.href}
              className="inline-flex h-9 items-center rounded-md border border-line px-3 text-sm font-medium hover:bg-raised"
            >
              {t("open")}
            </a>
          </div>
        </aside>
      ) : null}
    </div>
  );
}
