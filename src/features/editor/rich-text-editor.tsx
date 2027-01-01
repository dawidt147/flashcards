"use client";

import { useEffect, useRef, type KeyboardEvent } from "react";
import {
  Bold,
  Code,
  Heading3,
  Italic,
  Link2,
  List,
  ListOrdered,
  RemoveFormatting,
  Underline,
} from "lucide-react";
import { sanitizeRichText, stripRichText } from "@/lib/richtext/sanitize";
import { cn } from "@/lib/ui/cn";

type RichTextEditorProps = {
  id?: string;
  value: string;
  onChange: (html: string) => void;
  onFocus?: () => void;
  onCmdEnter?: () => void;
  placeholder?: string;
  compact?: boolean;
  maxLength?: number;
  minHeightClass?: string;
  textClassName?: string;
  footerLabel?: string;
  ariaLabel?: string;
};

type ToolItem =
  | { sep: true }
  | {
      sep?: false;
      cmd: string;
      val?: string;
      label: string;
      icon: typeof Bold;
      fullOnly?: boolean;
    };

const TOOLS: ToolItem[] = [
  { cmd: "bold", label: "Bold (⌘B)", icon: Bold },
  { cmd: "italic", label: "Italic (⌘I)", icon: Italic },
  { cmd: "underline", label: "Underline (⌘U)", icon: Underline },
  { sep: true },
  { cmd: "formatBlock", val: "h3", label: "Heading", icon: Heading3, fullOnly: true },
  { cmd: "insertUnorderedList", label: "Bulleted list", icon: List },
  { cmd: "insertOrderedList", label: "Numbered list", icon: ListOrdered, fullOnly: true },
  { sep: true },
  { cmd: "code", label: "Inline code", icon: Code },
  { cmd: "createLink", label: "Link", icon: Link2 },
  { cmd: "removeFormat", label: "Clear formatting", icon: RemoveFormatting, fullOnly: true },
];

export function RichTextEditor({
  id,
  value,
  onChange,
  onFocus,
  onCmdEnter,
  placeholder,
  compact = false,
  maxLength,
  minHeightClass = "min-h-[96px]",
  textClassName,
  footerLabel,
  ariaLabel,
}: RichTextEditorProps) {
  const editorRef = useRef<HTMLDivElement | null>(null);
  const lastEmittedRef = useRef<string>(value);

  useEffect(() => {
    const el = editorRef.current;
    if (!el) return;
    if (value !== lastEmittedRef.current && el.innerHTML !== value) {
      el.innerHTML = value;
      lastEmittedRef.current = value;
    }
  }, [value]);

  useEffect(() => {
    const el = editorRef.current;
    if (el && el.innerHTML !== value) {
      el.innerHTML = value;
      lastEmittedRef.current = value;
    }
    // Initial mount sync only
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function emit() {
    const el = editorRef.current;
    if (!el) return;
    const raw = el.innerHTML;
    const cleaned = stripRichText(raw) ? sanitizeRichText(raw) : "";
    lastEmittedRef.current = cleaned;
    onChange(cleaned);
  }

  function runCommand(cmd: string, val?: string) {
    const el = editorRef.current;
    if (!el) return;
    el.focus();

    if (cmd === "code") {
      const sel = window.getSelection();
      if (sel && sel.rangeCount > 0 && !sel.isCollapsed) {
        const range = sel.getRangeAt(0);
        const codeEl = document.createElement("code");
        codeEl.appendChild(range.extractContents());
        range.insertNode(codeEl);
        sel.removeAllRanges();
        const nextRange = document.createRange();
        nextRange.setStartAfter(codeEl);
        nextRange.collapse(true);
        sel.addRange(nextRange);
      }
    } else if (cmd === "createLink") {
      const sel = window.getSelection();
      if (sel && !sel.isCollapsed) {
        const href = window.prompt("Link URL (https://...)", "https://");
        if (href && /^https?:\/\//i.test(href.trim())) {
          document.execCommand("createLink", false, href.trim());
        }
      }
    } else {
      document.execCommand(cmd, false, val ? `<${val}>` : undefined);
    }

    emit();
  }

  function handleKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    if ((event.metaKey || event.ctrlKey) && event.key === "Enter" && onCmdEnter) {
      event.preventDefault();
      onCmdEnter();
    }
  }

  const visibleTools = TOOLS.filter((item) => !compact || item.sep || !item.fullOnly);
  const plainLen = stripRichText(value).length;

  return (
    <div
      className={cn(
        "overflow-hidden rounded-lg border border-line bg-bg transition-colors focus-within:border-cyan/60 focus-within:ring-2 focus-within:ring-cyan/15",
        compact && "rounded-none border-0 bg-transparent focus-within:ring-0",
      )}
    >
      <div
        className={cn(
          "flex flex-wrap items-center gap-0.5 px-2 py-1.5",
          compact
            ? "px-1.5 py-1 opacity-65 transition-opacity focus-within:opacity-100 hover:opacity-100"
            : "border-b border-line bg-surface",
        )}
      >
        {visibleTools.map((tool, index) => {
          if (tool.sep) {
            return <span key={`sep-${index}`} className="mx-1 h-4 w-px bg-line" />;
          }
          const Icon = tool.icon;
          return (
            <button
              key={tool.cmd}
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => runCommand(tool.cmd, tool.val)}
              title={tool.label}
              aria-label={tool.label}
              className="grid h-7 w-7 place-items-center rounded-md text-muted transition-colors hover:bg-raised hover:text-ink"
            >
              <Icon className="h-3.5 w-3.5" strokeWidth={1.9} />
            </button>
          );
        })}
      </div>

      <div
        ref={editorRef}
        id={id}
        contentEditable
        suppressContentEditableWarning
        role="textbox"
        aria-multiline="true"
        aria-label={ariaLabel}
        data-placeholder={placeholder}
        onInput={emit}
        onFocus={onFocus}
        onKeyDown={handleKeyDown}
        className={cn(
          "rte px-3.5 py-2.5 text-[15px] leading-relaxed text-ink outline-none",
          "empty:before:pointer-events-none empty:before:text-faint empty:before:content-[attr(data-placeholder)]",
          "[&_a]:text-cyan [&_a]:underline [&_a]:underline-offset-2 [&_b]:font-semibold [&_code]:rounded [&_code]:bg-raised [&_code]:px-1.5 [&_code]:py-0.5 [&_code]:font-mono [&_code]:text-[0.85em] [&_code]:text-cyan [&_h3]:my-1 [&_h3]:text-base [&_h3]:font-semibold [&_ol]:list-decimal [&_ol]:pl-5 [&_strong]:font-semibold [&_ul]:list-disc [&_ul]:pl-5",
          minHeightClass,
          textClassName,
        )}
      />

      {!compact && (footerLabel || maxLength) ? (
        <div className="flex items-center justify-between border-t border-line px-3.5 py-1.5 font-mono text-[10px] text-faint">
          <span>{footerLabel ?? "rich text"}</span>
          {maxLength ? (
            <span className={cn(plainLen > maxLength && "text-rose")}>
              {plainLen} / {maxLength}
            </span>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
