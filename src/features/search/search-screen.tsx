"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import { Play, Search } from "lucide-react";
import { useTranslations } from "next-intl";
import { descendantSlugs, flattenFolderTree } from "@/lib/folders/tree";
import {
  buildSearchIndex,
  normalizeSearchText,
  querySearchIndex,
  type SearchCard,
  type SearchSet,
} from "@/lib/search";
import type { Folder } from "@/types/interfaces";

export type { SearchCard, SearchSet };

const INITIAL_CARD_LIMIT = 50;
const CARD_PAGE_SIZE = 50;

function Highlight({ text, tokens }: { text: string; tokens: string[] }) {
  if (tokens.length === 0 || !text) {
    return text;
  }

  // Fold each UTF-16 code unit position cleanly so highlight indices always match `text`
  const foldedChars: string[] = [];
  const origIndex: number[] = [];
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    const folded = normalizeSearchText(ch);
    for (let k = 0; k < folded.length; k++) {
      foldedChars.push(folded[k]);
      origIndex.push(i);
    }
  }
  const folded = foldedChars.join("");

  const ranges: Array<[number, number]> = [];
  for (const token of tokens) {
    if (!token) continue;
    let cursor = 0;
    let found = folded.indexOf(token, cursor);
    while (found !== -1) {
      const start = origIndex[found];
      const end = origIndex[found + token.length - 1] + 1;
      ranges.push([start, end]);
      cursor = found + token.length;
      found = folded.indexOf(token, cursor);
    }
  }

  if (ranges.length === 0) {
    return text;
  }

  ranges.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const merged: Array<[number, number]> = [ranges[0]];
  for (let i = 1; i < ranges.length; i++) {
    const prev = merged[merged.length - 1];
    const cur = ranges[i];
    if (cur[0] <= prev[1]) {
      prev[1] = Math.max(prev[1], cur[1]);
    } else {
      merged.push(cur);
    }
  }

  const parts: Array<string | { mark: string; key: number }> = [];
  let cursor = 0;
  for (const [start, end] of merged) {
    if (start > cursor) {
      parts.push(text.slice(cursor, start));
    }
    parts.push({ mark: text.slice(start, end), key: start });
    cursor = end;
  }
  if (cursor < text.length) {
    parts.push(text.slice(cursor));
  }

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

export function SearchScreen({
  sets,
  folders = [],
}: {
  sets: SearchSet[];
  folders?: Folder[];
}) {
  const t = useTranslations("SearchPage");
  const params = useSearchParams();
  const [query, setQuery] = useState(() => params.get("q") ?? "");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [folderSlug, setFolderSlug] = useState<string | null>(null);
  const [cardLimit, setCardLimit] = useState(INITIAL_CARD_LIMIT);
  const inputRef = useRef<HTMLInputElement>(null);

  // Sync if URL query changes via browser back/forward
  useEffect(() => {
    const onPopState = () => {
      const next = new URLSearchParams(window.location.search).get("q") ?? "";
      setQuery(next);
      setCardLimit(INITIAL_CARD_LIMIT);
    };
    window.addEventListener("popstate", onPopState);
    return () => window.removeEventListener("popstate", onPopState);
  }, []);

  // Debounced URL update via History API so typing never triggers a Next.js RSC round-trip
  useEffect(() => {
    const timer = window.setTimeout(() => {
      const next = new URLSearchParams(window.location.search);
      if (query) {
        next.set("q", query);
      } else {
        next.delete("q");
      }
      const search = next.toString();
      const nextUrl = search ? `/dashboard/search?${search}` : "/dashboard/search";
      const currentUrl = `${window.location.pathname}${window.location.search}`;
      if (nextUrl !== currentUrl) {
        window.history.replaceState(null, "", nextUrl);
      }
    }, 250);
    return () => window.clearTimeout(timer);
  }, [query]);

  // Build pre-normalized search index once per corpus
  const index = useMemo(() => buildSearchIndex(sets), [sets]);

  const folderEntries = useMemo(() => {
    const usedSlugs = new Set(sets.flatMap((set) => set.folderSlugs));
    const flattened = flattenFolderTree(folders);
    return flattened.filter((entry) => {
      const subtree = descendantSlugs(folders, entry.folder.slug);
      for (const slug of subtree) {
        if (usedSlugs.has(slug)) return true;
      }
      return false;
    });
  }, [folders, sets]);

  const allowedFolderSlugs = useMemo(
    () => (folderSlug ? descendantSlugs(folders, folderSlug) : null),
    [folders, folderSlug],
  );

  const tokens = useMemo(() => {
    const normalized = normalizeSearchText(query.trim());
    return normalized ? normalized.split(/\s+/).filter(Boolean) : [];
  }, [query]);

  const { sets: matchedSets, cards: matchedCards } = useMemo(
    () => querySearchIndex(index, query, allowedFolderSlugs),
    [index, query, allowedFolderSlugs],
  );

  const visibleCards = useMemo(
    () => matchedCards.slice(0, cardLimit),
    [matchedCards, cardLimit],
  );
  const remainingCards = matchedCards.length - visibleCards.length;

  const selected =
    sets.find((set) => set.id === selectedId) ??
    matchedSets[0]?.set ??
    matchedCards[0]?.set ??
    null;

  function handleQueryChange(value: string) {
    setQuery(value);
    setCardLimit(INITIAL_CARD_LIMIT);
  }

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const field = inputRef.current;
      if (event.key === "/" && document.activeElement !== field) {
        event.preventDefault();
        field?.focus();
      }
      if (event.key === "Escape" && document.activeElement === field) {
        setQuery("");
        setCardLimit(INITIAL_CARD_LIMIT);
      }
    };

    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const hasQuery = tokens.length > 0;

  return (
    <div className="lg:grid lg:grid-cols-[minmax(0,1fr)_18rem] lg:items-start lg:gap-6">
      <div>
        <label className="relative block">
          <span className="sr-only">{t("label")}</span>
          <Search className="pointer-events-none absolute top-1/2 left-4 h-4 w-4 -translate-y-1/2 text-faint" />
          <input
            ref={inputRef}
            id="search-q"
            type="search"
            value={query}
            onChange={(event) => handleQueryChange(event.target.value)}
            placeholder={t("placeholder")}
            aria-label={t("label")}
            autoFocus
            className="!h-14 !rounded-xl !pr-12 !pl-11 !text-lg"
          />
        </label>
        {folderEntries.length > 0 ? (
          <div className="mt-3 flex flex-wrap gap-1.5">
            {folderEntries.map(({ folder, pathLabel }) => {
              const selectedFolder = folderSlug === folder.slug;
              return (
                <button
                  key={folder.slug}
                  type="button"
                  aria-pressed={selectedFolder}
                  onClick={() => {
                    setFolderSlug(selectedFolder ? null : folder.slug);
                    setCardLimit(INITIAL_CARD_LIMIT);
                  }}
                  className={
                    selectedFolder
                      ? "h-7 rounded-full border border-mint/50 bg-mint/10 px-2.5 text-xs text-ink"
                      : "h-7 rounded-full border border-line px-2.5 text-xs text-muted hover:text-ink"
                  }
                >
                  {pathLabel}
                </button>
              );
            })}
          </div>
        ) : null}
        {!hasQuery ? <p className="mt-4 text-sm text-muted">{t("hint")}</p> : null}
        {hasQuery && matchedSets.length === 0 && matchedCards.length === 0 ? (
          <p className="mt-4 text-sm text-muted">{t("empty", { query: query.trim() })}</p>
        ) : null}

        {matchedSets.length > 0 ? (
          <section className="mt-6">
            <h2 className="font-mono text-[11px] tracking-wider text-faint uppercase">
              {t("sets")} · {matchedSets.length}
            </h2>
            <ul className="mt-2 overflow-hidden rounded-xl border border-line bg-surface">
              {matchedSets.map(({ set }) => (
                <li key={set.id} className="border-b border-line last:border-b-0">
                  <a
                    href={set.href}
                    onMouseEnter={() => setSelectedId(set.id)}
                    onFocus={() => setSelectedId(set.id)}
                    className="block px-4 py-3 hover:bg-raised"
                  >
                    <p className="font-medium tracking-tight">
                      <Highlight text={set.title} tokens={tokens} />
                    </p>
                    {set.description ? (
                      <p className="mt-1 line-clamp-2 text-sm text-muted">
                        <Highlight text={set.description} tokens={tokens} />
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
              {visibleCards.map(({ card, set }) => (
                <li key={card.id} className="border-b border-line last:border-b-0">
                  <a
                    href={`${set.href}#${card.id}`}
                    onMouseEnter={() => setSelectedId(set.id)}
                    onFocus={() => setSelectedId(set.id)}
                    className="block px-4 py-3 hover:bg-raised"
                  >
                    <p className="font-medium tracking-tight">
                      <Highlight text={card.term} tokens={tokens} />
                    </p>
                    <p className="mt-1 text-sm text-muted">
                      <Highlight text={card.definition} tokens={tokens} />
                    </p>
                    <p className="mt-2 font-mono text-[11px] text-faint">
                      {t("inSet", { set: set.title })}
                      {set.folderTitle ? ` · ${set.folderTitle}` : ""}
                    </p>
                  </a>
                </li>
              ))}
            </ul>
            {remainingCards > 0 ? (
              <button
                type="button"
                onClick={() => setCardLimit((limit) => limit + CARD_PAGE_SIZE)}
                className="mt-3 inline-flex h-9 items-center rounded-md border border-line bg-surface px-3 text-sm text-muted hover:bg-raised hover:text-ink"
              >
                {t("showMore", { count: Math.min(remainingCards, CARD_PAGE_SIZE) })}
              </button>
            ) : null}
          </section>
        ) : null}
      </div>

      {selected && hasQuery ? (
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
