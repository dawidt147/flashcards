"use client";

import { useState } from "react";
import { Highlight, themes } from "prism-react-renderer";
import { Check, Copy } from "lucide-react";

export const CODE_LANGUAGES = [
  { value: "typescript", label: "TypeScript" },
  { value: "tsx", label: "TSX" },
  { value: "javascript", label: "JavaScript" },
  { value: "jsx", label: "JSX" },
  { value: "python", label: "Python" },
  { value: "sql", label: "SQL" },
  { value: "bash", label: "Bash" },
  { value: "json", label: "JSON" },
  { value: "html", label: "HTML" },
  { value: "css", label: "CSS" },
  { value: "go", label: "Go" },
  { value: "rust", label: "Rust" },
  { value: "plaintext", label: "Plain text" },
] as const;

export function codeLanguageLabel(value?: string) {
  const found = CODE_LANGUAGES.find((item) => item.value === value);
  return found ? found.label : value || "Plain text";
}

function normalizePrismLanguage(lang?: string): string {
  const lower = (lang ?? "plaintext").toLowerCase().trim();
  if (lower === "ts") return "typescript";
  if (lower === "js") return "javascript";
  if (lower === "sh" || lower === "shell" || lower === "zsh") return "bash";
  if (lower === "html") return "markup";
  return lower || "plaintext";
}

export function CodeBlock({
  code,
  language = "typescript",
}: {
  code: string;
  language?: string;
}) {
  const [copied, setCopied] = useState(false);
  const cleaned = code.replace(/^```[a-z]*\n?/i, "").replace(/\n?```$/, "");
  const prismLang = normalizePrismLanguage(language);

  async function handleCopy() {
    try {
      await navigator.clipboard.writeText(cleaned);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1500);
    } catch {
      // Clipboard unavailable.
    }
  }

  return (
    <div className="overflow-hidden rounded-xl border border-line bg-[#0b1020]">
      <div className="flex items-center justify-between border-b border-line/80 bg-surface/60 px-3.5 py-2">
        <span className="font-mono text-[11px] font-medium tracking-wider text-cyan uppercase">
          {codeLanguageLabel(language)}
        </span>
        <button
          type="button"
          onClick={handleCopy}
          className="inline-flex items-center gap-1.5 rounded-md border border-line px-2 py-1 font-mono text-[11px] text-muted transition hover:bg-raised hover:text-ink"
        >
          {copied ? <Check className="h-3 w-3 text-mint" /> : <Copy className="h-3 w-3" />}
          {copied ? "Copied" : "Copy"}
        </button>
      </div>
      <Highlight theme={themes.nightOwl} code={cleaned} language={prismLang}>
        {({ className, style, tokens, getLineProps, getTokenProps }) => (
          <pre
            className={`${className} overflow-x-auto px-4 py-3.5 font-mono text-[13px] leading-relaxed`}
            style={{ ...style, background: "transparent", margin: 0 }}
          >
            {tokens.map((line, i) => (
              <div key={i} {...getLineProps({ line })}>
                <span className="mr-4 inline-block w-5 select-none text-right text-[11px] text-faint/60">
                  {i + 1}
                </span>
                {line.map((token, key) => (
                  <span key={key} {...getTokenProps({ token })} />
                ))}
              </div>
            ))}
          </pre>
        )}
      </Highlight>
    </div>
  );
}
