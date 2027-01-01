const ALLOWED_TAGS = new Set([
  "b",
  "strong",
  "i",
  "em",
  "u",
  "h3",
  "ul",
  "ol",
  "li",
  "code",
  "a",
  "br",
  "p",
  "div",
]);

/**
 * Strip HTML tags to plain text (for length checks, validation, previews, and search).
 */
export function stripRichText(html: string): string {
  if (!html) return "";
  return html
    .replace(/<br\s*\/?>/gi, " ")
    .replace(/<\/(p|div|li|h3)>/gi, " ")
    .replace(/<[^>]*>/g, "")
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * Strict lightweight HTML sanitizer for WYSIWYG fields (works on both server & client).
 */
export function sanitizeRichText(input: string): string {
  if (!input) return "";
  const cleaned = input
    .replace(/<script[\s\S]*?<\/script>/gi, "")
    .replace(/<style[\s\S]*?<\/style>/gi, "")
    .replace(/<!--[\s\S]*?-->/g, "");

  return cleaned
    .replace(/<(\/?)([a-z0-9]+)([^>]*)>/gi, (_match, slash: string, rawTag: string, attrs: string) => {
      const tag = rawTag.toLowerCase();
      if (!ALLOWED_TAGS.has(tag)) return "";
      if (slash) return `</${tag}>`;
      if (tag === "br") return "<br />";
      if (tag === "a") {
        const hrefMatch = attrs.match(/\bhref\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/i);
        const href = (hrefMatch?.[1] ?? hrefMatch?.[2] ?? hrefMatch?.[3] ?? "").trim();
        if (/^https?:\/\//i.test(href)) {
          const safeHref = href.replace(/"/g, "&quot;");
          return `<a href="${safeHref}" target="_blank" rel="noopener noreferrer">`;
        }
        return "<a>";
      }
      return `<${tag}>`;
    })
    .trim();
}
