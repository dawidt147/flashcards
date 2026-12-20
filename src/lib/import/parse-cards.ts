export type TermDelimiterMode = "tab" | "comma" | "custom";
export type CardDelimiterMode = "newline" | "semicolon" | "custom";

export type ParseCardsOptions = {
  termMode: TermDelimiterMode;
  customTermDelimiter: string;
  cardMode: CardDelimiterMode;
  customCardDelimiter: string;
  swap?: boolean;
  withExamples?: boolean;
};

export type ParsedImportCard = {
  term: string;
  definition: string;
  termExample?: string;
  definitionExample?: string;
  incomplete: boolean;
};

export type ParseCardsResult = {
  cards: ParsedImportCard[];
  validCount: number;
  incompleteCount: number;
};

function unescapeDelimiter(value: string): string {
  return value.replace(/\\n/g, "\n").replace(/\\t/g, "\t");
}

function resolveTermDelimiter(mode: TermDelimiterMode, custom: string): string {
  if (mode === "tab") return "\t";
  if (mode === "comma") return ",";
  return unescapeDelimiter(custom);
}

function resolveCardDelimiter(mode: CardDelimiterMode, custom: string): string {
  if (mode === "newline") return "\n";
  if (mode === "semicolon") return ";";
  return unescapeDelimiter(custom);
}

export function parseImportedCards(
  rawInput: string,
  options: ParseCardsOptions,
): ParseCardsResult {
  const normalized = rawInput.replace(/\r\n/g, "\n").replace(/\r/g, "\n");
  if (!normalized.trim()) {
    return { cards: [], validCount: 0, incompleteCount: 0 };
  }

  const cardDelimiter = resolveCardDelimiter(options.cardMode, options.customCardDelimiter);
  const termDelimiter = resolveTermDelimiter(options.termMode, options.customTermDelimiter);

  const chunks = cardDelimiter ? normalized.split(cardDelimiter) : [normalized];

  const cards: ParsedImportCard[] = [];
  let validCount = 0;
  let incompleteCount = 0;

  for (const chunk of chunks) {
    if (!chunk.trim()) continue;

    let left = chunk.trim();
    let leftExample = "";
    let right = "";
    let rightExample = "";

    if (termDelimiter) {
      if (options.withExamples) {
        const parts = chunk.split(termDelimiter).map((p) => p.trim());
        if (parts.length >= 4) {
          left = parts[0] ?? "";
          leftExample = parts[1] ?? "";
          right = parts[2] ?? "";
          rightExample = parts.slice(3).join(termDelimiter).trim();
        } else if (parts.length === 3) {
          left = parts[0] ?? "";
          leftExample = parts[1] ?? "";
          right = parts[2] ?? "";
        } else {
          left = parts[0] ?? "";
          right = parts[1] ?? "";
        }
      } else {
        const splitIndex = chunk.indexOf(termDelimiter);
        if (splitIndex !== -1) {
          left = chunk.slice(0, splitIndex).trim();
          right = chunk.slice(splitIndex + termDelimiter.length).trim();
        }
      }
    }

    const term = options.swap ? right : left;
    const definition = options.swap ? left : right;
    const termExample = (options.swap ? rightExample : leftExample) || undefined;
    const definitionExample = (options.swap ? leftExample : rightExample) || undefined;

    if (!term && !definition) continue;

    const incomplete = !term || !definition;
    if (incomplete) {
      incompleteCount += 1;
    } else {
      validCount += 1;
    }

    cards.push({ term, definition, termExample, definitionExample, incomplete });
  }

  return { cards, validCount, incompleteCount };
}
