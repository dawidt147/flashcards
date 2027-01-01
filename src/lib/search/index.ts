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
  folderSlugs: string[];
  cards: SearchCard[];
};

export type IndexedCard = SearchCard & {
  set: SearchSet;
  normTerm: string;
  normDef: string;
};

export type IndexedSet = {
  set: SearchSet;
  normTitle: string;
  normDesc: string;
};

export type SearchIndex = {
  sets: IndexedSet[];
  cards: IndexedCard[];
};

export type RankedSetMatch = {
  set: SearchSet;
  score: number;
};

export type RankedCardMatch = {
  card: SearchCard;
  set: SearchSet;
  score: number;
};

const COMBINING_MARKS = /\p{M}/gu;

/**
 * Fast, accent-insensitive folding including Polish `ł`/`Ł` (which NFD does not decompose).
 */
export function normalizeSearchText(value: string): string {
  if (!value) {
    return "";
  }
  return value
    .replace(/[łŁ]/g, "l")
    .normalize("NFD")
    .replace(COMBINING_MARKS, "")
    .toLowerCase();
}

export function buildSearchIndex(sets: SearchSet[]): SearchIndex {
  const indexedSets: IndexedSet[] = new Array(sets.length);
  const indexedCards: IndexedCard[] = [];

  for (let i = 0; i < sets.length; i++) {
    const set = sets[i];
    indexedSets[i] = {
      set,
      normTitle: normalizeSearchText(set.title),
      normDesc: normalizeSearchText(set.description),
    };
    for (let j = 0; j < set.cards.length; j++) {
      const card = set.cards[j];
      indexedCards.push({
        id: card.id,
        term: card.term,
        definition: card.definition,
        set,
        normTerm: normalizeSearchText(card.term),
        normDef: normalizeSearchText(card.definition),
      });
    }
  }

  return { sets: indexedSets, cards: indexedCards };
}

function scoreField(haystack: string, tokens: string[], weight: number): number {
  if (!haystack) {
    return 0;
  }

  let total = 0;
  for (let i = 0; i < tokens.length; i++) {
    const token = tokens[i];
    const pos = haystack.indexOf(token);
    if (pos === -1) {
      return 0;
    }
    if (haystack === token) {
      total += 100 * weight;
    } else if (pos === 0) {
      total += 60 * weight;
    } else {
      const prev = haystack.charCodeAt(pos - 1);
      // Word boundary (space, punctuation, dash, slash, parens)
      const isBoundary = prev <= 47 || (prev >= 58 && prev <= 64);
      total += (isBoundary ? 35 : 15) * weight;
    }
  }
  return total;
}

function scorePair(primary: string, secondary: string, tokens: string[]): number {
  // Fast path for single-token query (most common while typing)
  if (tokens.length === 1) {
    const token = tokens[0];
    const pIdx = primary.indexOf(token);
    const sIdx = secondary.indexOf(token);
    if (pIdx === -1 && sIdx === -1) {
      return 0;
    }
    let score = 0;
    if (pIdx !== -1) {
      if (primary === token) score += 200;
      else if (pIdx === 0) score += 120;
      else {
        const prev = primary.charCodeAt(pIdx - 1);
        score += prev <= 47 || (prev >= 58 && prev <= 64) ? 70 : 30;
      }
    }
    if (sIdx !== -1) {
      if (secondary === token) score += 100;
      else if (sIdx === 0) score += 60;
      else {
        const prev = secondary.charCodeAt(sIdx - 1);
        score += prev <= 47 || (prev >= 58 && prev <= 64) ? 35 : 15;
      }
    }
    return score;
  }

  // Multi-token: every token must match either primary or secondary
  let total = 0;
  for (let i = 0; i < tokens.length; i++) {
    const token = tokens[i];
    const pScore = scoreField(primary, [token], 2);
    const sScore = scoreField(secondary, [token], 1);
    if (pScore === 0 && sScore === 0) {
      return 0;
    }
    total += pScore + sScore;
  }
  return total;
}

export function querySearchIndex(
  index: SearchIndex,
  rawQuery: string,
  allowedFolderSlugs: Set<string> | null,
): {
  sets: RankedSetMatch[];
  cards: RankedCardMatch[];
} {
  const normalized = normalizeSearchText(rawQuery.trim());
  if (!normalized) {
    return { sets: [], cards: [] };
  }

  const tokens = normalized.split(/\s+/).filter(Boolean);
  if (tokens.length === 0) {
    return { sets: [], cards: [] };
  }

  const matchedSets: RankedSetMatch[] = [];
  for (let i = 0; i < index.sets.length; i++) {
    const entry = index.sets[i];
    if (allowedFolderSlugs && !entry.set.folderSlugs.some((slug) => allowedFolderSlugs.has(slug))) {
      continue;
    }
    const score = scorePair(entry.normTitle, entry.normDesc, tokens);
    if (score > 0) {
      matchedSets.push({ set: entry.set, score });
    }
  }
  matchedSets.sort((a, b) => b.score - a.score);

  const matchedCards: RankedCardMatch[] = [];
  for (let i = 0; i < index.cards.length; i++) {
    const entry = index.cards[i];
    if (allowedFolderSlugs && !entry.set.folderSlugs.some((slug) => allowedFolderSlugs.has(slug))) {
      continue;
    }
    const score = scorePair(entry.normTerm, entry.normDef, tokens);
    if (score > 0) {
      matchedCards.push({
        card: { id: entry.id, term: entry.term, definition: entry.definition },
        set: entry.set,
        score,
      });
    }
  }
  matchedCards.sort((a, b) => b.score - a.score);

  return { sets: matchedSets, cards: matchedCards };
}
