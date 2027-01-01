export type WikimediaImageResult = {
  id: string;
  thumb: string;
  full: string;
  name: string;
  license: string;
  artist: string;
  credit: string;
};

const searchCache = new Map<string, WikimediaImageResult[]>();

function stripHtmlTags(html: string): string {
  return html
    .replace(/<[^>]*>/g, " ")
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/\s+/g, " ")
    .trim();
}

export async function searchWikimediaImages(
  rawQuery: string,
  signal?: AbortSignal,
): Promise<WikimediaImageResult[]> {
  const query = rawQuery.trim();
  if (!query) return [];

  const cached = searchCache.get(query.toLowerCase());
  if (cached) return cached;

  const params = new URLSearchParams({
    action: "query",
    format: "json",
    origin: "*",
    generator: "search",
    gsrnamespace: "6",
    gsrlimit: "24",
    gsrsearch: `${query} filetype:bitmap`,
    prop: "imageinfo",
    iiprop: "url|extmetadata",
    iiurlwidth: "320",
    iiextmetadatafilter: "LicenseShortName|Artist",
  });

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 8000);
  const onAbort = () => controller.abort();
  signal?.addEventListener("abort", onAbort, { once: true });

  try {
    const res = await fetch(`https://commons.wikimedia.org/w/api.php?${params.toString()}`, {
      signal: controller.signal,
    });
    if (!res.ok) {
      throw new Error(`HTTP ${res.status}`);
    }

    type PageInfo = {
      pageid: number;
      index: number;
      title: string;
      imageinfo?: Array<{
        url?: string;
        thumburl?: string;
        extmetadata?: {
          LicenseShortName?: { value?: string };
          Artist?: { value?: string };
        };
      }>;
    };

    const data = (await res.json()) as { query?: { pages?: Record<string, PageInfo> } };
    const pages = Object.values(data.query?.pages ?? {}).sort((a, b) => a.index - b.index);

    const results: WikimediaImageResult[] = [];
    for (const page of pages) {
      const info = page.imageinfo?.[0];
      if (!info?.thumburl || !info.url) continue;
      const meta = info.extmetadata ?? {};
      const license = stripHtmlTags(meta.LicenseShortName?.value ?? "") || "Wikimedia Commons";
      const artist = stripHtmlTags(meta.Artist?.value ?? "") || "Unknown author";
      const name = page.title
        .replace(/^File:/i, "")
        .replace(/\.[a-z0-9]+$/i, "")
        .replace(/_/g, " ")
        .trim();

      results.push({
        id: `wm-${page.pageid}`,
        thumb: info.thumburl,
        full: info.url,
        name,
        license,
        artist,
        credit: `${artist} · ${license} · Wikimedia Commons`,
      });
      if (results.length >= 12) break;
    }

    searchCache.set(query.toLowerCase(), results);
    return results;
  } finally {
    clearTimeout(timeout);
    signal?.removeEventListener("abort", onAbort);
  }
}

export function clearWikimediaCache(query: string) {
  searchCache.delete(query.trim().toLowerCase());
}
