export type StoredCard = {
  id: string;
  term: string;
  definition: string;
  termExample?: string;
  definitionExample?: string;
  termLanguage?: string;
  definitionLanguage?: string;
  imageUrl?: string;
  imageStorageId?: string;
  imageAlt?: string;
  imageCredit?: string;
};

type CardDoc = {
  _id: string;
  _creationTime: number;
  data: unknown;
};

function text(data: unknown, key: string) {
  if (!data || typeof data !== "object" || !(key in data)) {
    return "";
  }

  const value = (data as Record<string, unknown>)[key];
  return typeof value === "string" ? value : "";
}

function orderOf(data: unknown, fallback: number) {
  if (!data || typeof data !== "object" || !("order" in data)) {
    return fallback;
  }

  const value = (data as Record<string, unknown>).order;
  return typeof value === "number" ? value : fallback;
}

export function readStoredCards(docs: CardDoc[]): StoredCard[] {
  return docs
    .map((doc, index) => ({
      id: doc._id,
      term: text(doc.data, "term"),
      definition: text(doc.data, "definition"),
      termExample: text(doc.data, "termExample") || undefined,
      definitionExample: text(doc.data, "definitionExample") || undefined,
      termLanguage: text(doc.data, "termLanguage") || undefined,
      definitionLanguage: text(doc.data, "definitionLanguage") || undefined,
      imageUrl: text(doc.data, "imageUrl") || undefined,
      imageStorageId: text(doc.data, "imageStorageId") || undefined,
      imageAlt: text(doc.data, "imageAlt") || undefined,
      imageCredit: text(doc.data, "imageCredit") || undefined,
      order: orderOf(doc.data, index),
      created: doc._creationTime,
    }))
    .sort((left, right) => left.order - right.order || left.created - right.created)
    .map(
      ({
        id,
        term,
        definition,
        termExample,
        definitionExample,
        termLanguage,
        definitionLanguage,
        imageUrl,
        imageStorageId,
        imageAlt,
        imageCredit,
      }) => ({
        id,
        term,
        definition,
        termExample,
        definitionExample,
        termLanguage,
        definitionLanguage,
        imageUrl,
        imageStorageId,
        imageAlt,
        imageCredit,
      }),
    );
}
