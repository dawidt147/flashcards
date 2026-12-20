"use client";

import { useEffect, useMemo, useState, type KeyboardEvent } from "react";
import { useTranslations } from "next-intl";
import { ArrowLeftRight, Upload, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  parseImportedCards,
  type CardDelimiterMode,
  type ParsedImportCard,
  type TermDelimiterMode,
} from "@/lib/import/parse-cards";
import { cn } from "@/lib/ui/cn";

type ImportModalProps = {
  open: boolean;
  withExamples?: boolean;
  onClose: () => void;
  onImport: (cards: ParsedImportCard[]) => void;
};

export function ImportModal({ open, withExamples = false, onClose, onImport }: ImportModalProps) {
  const t = useTranslations("EditorPage.import");
  const [rawText, setRawText] = useState("");
  const [termMode, setTermMode] = useState<TermDelimiterMode>("tab");
  const [customTerm, setCustomTerm] = useState("-");
  const [cardMode, setCardMode] = useState<CardDelimiterMode>("newline");
  const [customCard, setCustomCard] = useState("\\n\\n");
  const [swap, setSwap] = useState(false);

  const parsed = useMemo(
    () =>
      parseImportedCards(rawText, {
        termMode,
        customTermDelimiter: customTerm,
        cardMode,
        customCardDelimiter: customCard,
        swap,
        withExamples,
      }),
    [rawText, termMode, customTerm, cardMode, customCard, swap, withExamples],
  );

  useEffect(() => {
    if (!open) return;

    function handleKeyDown(event: globalThis.KeyboardEvent) {
      if (event.key === "Escape") {
        onClose();
      }
    }

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  function handleTextareaKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key !== "Tab") return;
    event.preventDefault();
    const target = event.currentTarget;
    const start = target.selectionStart;
    const end = target.selectionEnd;
    const next = `${rawText.slice(0, start)}\t${rawText.slice(end)}`;
    setRawText(next);
    requestAnimationFrame(() => {
      target.selectionStart = start + 1;
      target.selectionEnd = start + 1;
    });
  }

  function handleConfirm() {
    if (parsed.cards.length === 0) return;
    onImport(parsed.cards);
    setRawText("");
    onClose();
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-bg/80 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="import-modal-title"
      onClick={(event) => {
        if (event.target === event.currentTarget) {
          onClose();
        }
      }}
    >
      <div className="flex max-h-[90vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl border border-line bg-surface shadow-2xl">
        <div className="flex items-start justify-between gap-4 border-b border-line px-5 py-4 sm:px-6">
          <div>
            <h2 id="import-modal-title" className="text-base font-semibold tracking-tight text-ink">
              {t("title")}
            </h2>
            <p className="mt-1 text-sm text-muted">{t("subtitle")}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={t("close")}
            className="grid h-8 w-8 shrink-0 place-items-center rounded-md border border-line text-muted hover:bg-raised hover:text-ink"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-5 py-5 sm:px-6">
          <textarea
            value={rawText}
            onChange={(event) => setRawText(event.target.value)}
            onKeyDown={handleTextareaKeyDown}
            placeholder={withExamples ? t("placeholderExamples") : t("placeholder")}
            rows={7}
            spellCheck={false}
            className="w-full rounded-xl border border-line bg-bg p-3.5 font-mono text-sm leading-relaxed text-ink placeholder:text-faint focus:border-cyan focus:outline-none"
          />

          <div className="mt-5 grid gap-6 sm:grid-cols-2 lg:grid-cols-[1fr_1fr_auto] lg:items-start">
            <fieldset>
              <legend className="text-sm font-semibold text-ink">{t("betweenTermAndDef")}</legend>
              <div className="mt-3 space-y-2.5">
                <RadioOption
                  name="term-delimiter"
                  checked={termMode === "tab"}
                  onSelect={() => setTermMode("tab")}
                  label={t("tab")}
                />
                <RadioOption
                  name="term-delimiter"
                  checked={termMode === "comma"}
                  onSelect={() => setTermMode("comma")}
                  label={t("comma")}
                />
                <div className="flex items-center gap-2.5">
                  <RadioOption
                    name="term-delimiter"
                    checked={termMode === "custom"}
                    onSelect={() => setTermMode("custom")}
                    label={t("custom")}
                    hideLabel
                  />
                  <input
                    type="text"
                    value={customTerm}
                    onFocus={() => setTermMode("custom")}
                    onChange={(event) => {
                      setTermMode("custom");
                      setCustomTerm(event.target.value);
                    }}
                    placeholder={t("customTermPlaceholder")}
                    aria-label={t("customTermAria")}
                    className="h-9 w-36 rounded-md border border-line bg-bg px-2.5 font-mono text-sm text-ink placeholder:text-faint focus:border-cyan focus:outline-none"
                  />
                </div>
              </div>
            </fieldset>

            <fieldset>
              <legend className="text-sm font-semibold text-ink">{t("betweenCards")}</legend>
              <div className="mt-3 space-y-2.5">
                <RadioOption
                  name="card-delimiter"
                  checked={cardMode === "newline"}
                  onSelect={() => setCardMode("newline")}
                  label={t("newLine")}
                />
                <RadioOption
                  name="card-delimiter"
                  checked={cardMode === "semicolon"}
                  onSelect={() => setCardMode("semicolon")}
                  label={t("semicolon")}
                />
                <div className="flex items-center gap-2.5">
                  <RadioOption
                    name="card-delimiter"
                    checked={cardMode === "custom"}
                    onSelect={() => setCardMode("custom")}
                    label={t("custom")}
                    hideLabel
                  />
                  <input
                    type="text"
                    value={customCard}
                    onFocus={() => setCardMode("custom")}
                    onChange={(event) => {
                      setCardMode("custom");
                      setCustomCard(event.target.value);
                    }}
                    placeholder={t("customCardPlaceholder")}
                    aria-label={t("customCardAria")}
                    className="h-9 w-36 rounded-md border border-line bg-bg px-2.5 font-mono text-sm text-ink placeholder:text-faint focus:border-cyan focus:outline-none"
                  />
                </div>
              </div>
            </fieldset>

            <div className="sm:col-span-2 lg:col-span-1">
              <p className="text-sm font-semibold text-ink">{t("options")}</p>
              <button
                type="button"
                aria-pressed={swap}
                onClick={() => setSwap((current) => !current)}
                className={cn(
                  "mt-3 inline-flex h-9 items-center gap-2 rounded-md border px-3 text-xs font-medium transition-colors",
                  swap
                    ? "border-cyan bg-cyan/10 text-cyan"
                    : "border-line bg-bg text-muted hover:text-ink",
                )}
              >
                <ArrowLeftRight className="h-3.5 w-3.5" />
                {t("swap")}
              </button>
            </div>
          </div>

          <div className="mt-6">
            <div className="flex flex-wrap items-center gap-2.5">
              <h3 className="text-sm font-semibold text-ink">{t("preview")}</h3>
              <span className="font-mono text-xs text-muted">
                {t("cardCount", { count: parsed.cards.length })}
              </span>
              {parsed.incompleteCount > 0 ? (
                <span className="rounded-full border border-amber/30 bg-amber/10 px-2 py-0.5 font-mono text-[11px] text-amber">
                  {t("incompleteCount", { count: parsed.incompleteCount })}
                </span>
              ) : null}
            </div>

            {parsed.cards.length === 0 ? (
              <p className="mt-3 text-sm text-faint">{t("emptyPreview")}</p>
            ) : (
              <ul className="mt-3 space-y-2">
                {parsed.cards.map((card, index) => (
                  <li
                    key={`${index}-${card.term}-${card.definition}`}
                    className={cn(
                      "grid gap-3 rounded-lg border bg-bg px-3.5 py-2.5 sm:grid-cols-[28px_1fr_1fr] sm:items-start",
                      card.incomplete ? "border-amber/40" : "border-line",
                    )}
                  >
                    <span className="font-mono text-[11px] text-faint sm:pt-0.5">
                      {String(index + 1).padStart(2, "0")}
                    </span>
                    <div className="min-w-0">
                      <p className="font-mono text-[10px] tracking-wider text-faint uppercase sm:hidden">
                        {t("termLabel")}
                      </p>
                      <p className="break-words text-sm text-ink">
                        {card.term || <span className="text-faint">—</span>}
                      </p>
                      {card.termExample ? (
                        <p className="mt-1 break-words text-xs italic text-muted">{card.termExample}</p>
                      ) : null}
                    </div>
                    <div className="min-w-0 sm:border-l sm:border-line sm:pl-3">
                      <p className="font-mono text-[10px] tracking-wider text-faint uppercase sm:hidden">
                        {t("definitionLabel")}
                      </p>
                      <p className="break-words text-sm text-muted">
                        {card.definition || <span className="text-faint">—</span>}
                      </p>
                      {card.definitionExample ? (
                        <p className="mt-1 break-words text-xs italic text-faint">{card.definitionExample}</p>
                      ) : null}
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>

        <div className="flex items-center justify-end gap-2.5 border-t border-line bg-surface px-5 py-3.5 sm:px-6">
          <Button type="button" variant="ghost" onClick={onClose}>
            {t("cancel")}
          </Button>
          <Button
            type="button"
            onClick={handleConfirm}
            disabled={parsed.cards.length === 0}
          >
            <Upload className="mr-1.5 h-3.5 w-3.5" />
            {parsed.cards.length > 0
              ? t("confirmCount", { count: parsed.cards.length })
              : t("confirm")}
          </Button>
        </div>
      </div>
    </div>
  );
}

function RadioOption({
  name,
  checked,
  onSelect,
  label,
  hideLabel = false,
}: {
  name: string;
  checked: boolean;
  onSelect: () => void;
  label: string;
  hideLabel?: boolean;
}) {
  return (
    <label className="flex cursor-pointer items-center gap-2.5 text-sm text-ink">
      <input
        type="radio"
        name={name}
        checked={checked}
        onChange={onSelect}
        className="h-4 w-4 accent-cyan"
      />
      {hideLabel ? <span className="sr-only">{label}</span> : <span>{label}</span>}
    </label>
  );
}
