"use client";

import { useEffect, useRef, useState } from "react";
import {
  AlertCircle,
  Check,
  Image as ImageIcon,
  Loader2,
  RotateCw,
  Search,
  Upload,
  X,
} from "lucide-react";
import {
  clearWikimediaCache,
  searchWikimediaImages,
  type WikimediaImageResult,
} from "@/lib/media/wikimedia";
import { stripRichText } from "@/lib/richtext/sanitize";
import { cn } from "@/lib/ui/cn";

export type SelectedCardImage = {
  imageUrl: string;
  imageStorageId?: string;
  imageAlt?: string;
  imageCredit?: string;
};

type CardImageModalProps = {
  open: boolean;
  frontText: string;
  backText: string;
  initialImage?: SelectedCardImage;
  onClose: () => void;
  onApply: (image: SelectedCardImage | null) => void;
};

export function CardImageModal({
  open,
  frontText,
  backText,
  initialImage,
  onClose,
  onApply,
}: CardImageModalProps) {
  const cleanFront = stripRichText(frontText);
  const cleanBack = stripRichText(backText);
  const [tab, setTab] = useState<"search" | "upload">("search");
  const [source, setSource] = useState<"back" | "front">(cleanBack ? "back" : "front");
  const [query, setQuery] = useState(cleanBack || cleanFront);
  const [results, setResults] = useState<WikimediaImageResult[]>([]);
  const [status, setStatus] = useState<"idle" | "loading" | "results" | "empty" | "error">("idle");
  const [errorMsg, setErrorMsg] = useState("");
  const [selected, setSelected] = useState<SelectedCardImage | null>(initialImage ?? null);
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [dragging, setDragging] = useState(false);
  const fileRef = useRef<HTMLInputElement | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    if (!open) return;
    const defaultSrc = cleanBack ? "back" : "front";
    const initialQ = cleanBack || cleanFront;
    setTab("search");
    setSource(defaultSrc);
    setQuery(initialQ);
    setSelected(initialImage ?? null);
    setUploadError(null);
    if (initialQ) {
      void runSearch(initialQ);
    } else {
      setResults([]);
      setStatus("idle");
    }
    return () => {
      abortRef.current?.abort();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  useEffect(() => {
    if (!open) return;
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") onClose();
    }
    function onPaste(e: ClipboardEvent) {
      const item = Array.from(e.clipboardData?.items ?? []).find((i) =>
        i.type.startsWith("image/"),
      );
      if (item) {
        e.preventDefault();
        setTab("upload");
        const file = item.getAsFile();
        if (file) void handleUploadFile(file);
      }
    }
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("paste", onPaste);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("paste", onPaste);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  async function runSearch(rawQ: string) {
    const q = rawQ.trim();
    abortRef.current?.abort();
    if (!q) {
      setResults([]);
      setStatus("idle");
      return;
    }
    const ctrl = new AbortController();
    abortRef.current = ctrl;
    setStatus("loading");
    setErrorMsg("");
    try {
      const found = await searchWikimediaImages(q, ctrl.signal);
      if (abortRef.current !== ctrl) return;
      setResults(found);
      setStatus(found.length > 0 ? "results" : "empty");
    } catch (err) {
      if (abortRef.current !== ctrl) return;
      setStatus("error");
      setErrorMsg(
        err instanceof Error && err.name === "AbortError"
          ? "Image search timed out."
          : "Couldn’t reach Wikimedia Commons.",
      );
    }
  }

  async function handleUploadFile(file: File) {
    if (!/^image\/(png|jpe?g|webp|gif)$/.test(file.type)) {
      setUploadError("Unsupported image format. Use PNG, JPG, WebP, or GIF.");
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setUploadError(`Image is ${(file.size / 1048576).toFixed(1)} MB. Limit is 5 MB.`);
      return;
    }
    setUploadError(null);
    setUploading(true);
    try {
      const form = new FormData();
      form.append("file", file);
      const res = await fetch("/api/media/upload", { method: "POST", body: form });
      const data = (await res.json()) as { url?: string; storageId?: string; error?: string };
      if (!res.ok || !data.url || !data.storageId) {
        throw new Error(data.error ?? "Upload failed.");
      }
      setSelected({
        imageUrl: data.url,
        imageStorageId: data.storageId,
        imageAlt: file.name || cleanFront || cleanBack || "Card image",
        imageCredit: "Uploaded image",
      });
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : "Upload failed.");
    } finally {
      setUploading(false);
    }
  }

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-[2px]"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Pick card image"
        className="flex max-h-[calc(100vh-2rem)] w-full max-w-[740px] flex-col rounded-2xl border border-line bg-surface shadow-2xl"
      >
        {/* Header */}
        <div className="flex items-center gap-3 border-b border-line px-5 py-4">
          <span className="grid h-9 w-9 place-items-center rounded-lg bg-cyan/10 text-cyan">
            <ImageIcon className="h-4 w-4" />
          </span>
          <div className="min-w-0 flex-1">
            <h2 className="font-semibold tracking-tight text-ink">Card image</h2>
            <p className="font-mono text-[11px] text-faint">
              Search Wikimedia Commons or upload / paste (⌘V)
            </p>
          </div>
          <div className="flex h-9 rounded-lg border border-line p-0.5 text-xs font-medium">
            <button
              type="button"
              onClick={() => setTab("search")}
              className={cn(
                "flex items-center gap-1.5 rounded-md px-3 transition-colors",
                tab === "search" ? "bg-raised text-ink" : "text-muted hover:text-ink",
              )}
            >
              <Search className="h-3 w-3" />
              Search
            </button>
            <button
              type="button"
              onClick={() => setTab("upload")}
              className={cn(
                "flex items-center gap-1.5 rounded-md px-3 transition-colors",
                tab === "upload" ? "bg-raised text-ink" : "text-muted hover:text-ink",
              )}
            >
              <Upload className="h-3 w-3" />
              Upload
            </button>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="grid h-8 w-8 place-items-center rounded-md text-faint hover:bg-raised hover:text-ink"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5">
          {tab === "search" ? (
            <div>
              <div className="flex gap-2">
                <div className="relative flex-1">
                  <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-faint" />
                  <input
                    type="text"
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        e.preventDefault();
                        void runSearch(query);
                      }
                    }}
                    placeholder="Search images by name…"
                    className="h-10 w-full rounded-lg border border-line bg-bg pl-9 pr-3 text-sm text-ink placeholder:text-faint focus:border-cyan/60 focus:outline-none"
                  />
                </div>
                <button
                  type="button"
                  onClick={() => void runSearch(query)}
                  className="h-10 rounded-lg border border-line px-4 text-sm font-medium text-ink hover:bg-raised"
                >
                  Search
                </button>
              </div>

              <div className="mt-2.5 flex flex-wrap items-center gap-2 font-mono text-[11px] text-faint">
                <span>search with</span>
                {(["back", "front"] as const).map((side) => {
                  const text = side === "back" ? cleanBack : cleanFront;
                  const active = source === side && query === text && Boolean(text);
                  return (
                    <button
                      key={side}
                      type="button"
                      disabled={!text}
                      onClick={() => {
                        setSource(side);
                        setQuery(text);
                        void runSearch(text);
                      }}
                      className={cn(
                        "max-w-[180px] truncate rounded border px-2 py-0.5 transition-colors disabled:opacity-40",
                        active
                          ? "border-cyan/50 bg-cyan/10 text-cyan"
                          : "border-line text-muted hover:text-ink",
                      )}
                    >
                      {side} · {text || "—"}
                    </button>
                  );
                })}
                <span className="ml-auto hidden sm:inline">via Wikimedia Commons</span>
              </div>

              <div className="mt-3 grid min-h-[180px] grid-cols-3 gap-2 sm:grid-cols-6">
                {status === "loading"
                  ? Array.from({ length: 12 }).map((_, i) => (
                      <div key={i} className="aspect-square animate-pulse rounded-lg bg-raised" />
                    ))
                  : status === "results"
                    ? results.map((item) => {
                        const isPicked =
                          selected?.imageUrl === item.thumb || selected?.imageUrl === item.full;
                        return (
                          <button
                            key={item.id}
                            type="button"
                            onClick={() =>
                              setSelected(
                                isPicked
                                  ? null
                                  : {
                                      imageUrl: item.thumb,
                                      imageAlt: item.name,
                                      imageCredit: item.credit,
                                    },
                              )
                            }
                            title={`${item.name} · ${item.license}`}
                            className={cn(
                              "group relative aspect-square overflow-hidden rounded-lg border bg-raised transition-all",
                              isPicked
                                ? "border-cyan ring-2 ring-cyan/40"
                                : "border-line hover:border-faint",
                            )}
                          >
                            <img
                              src={item.thumb}
                              alt={item.name}
                              loading="lazy"
                              className="h-full w-full object-cover"
                            />
                            {isPicked ? (
                              <span className="absolute right-1 top-1 grid h-5 w-5 place-items-center rounded-full bg-cyan text-onaccent">
                                <Check className="h-3 w-3" />
                              </span>
                            ) : null}
                            <span className="absolute inset-x-0 bottom-0 truncate bg-gradient-to-t from-black/80 to-transparent px-1.5 py-1 text-left font-mono text-[9px] text-white/90 opacity-0 transition-opacity group-hover:opacity-100">
                              {item.license}
                            </span>
                          </button>
                        );
                      })
                    : status === "empty" ? (
                      <div className="col-span-full flex flex-col items-center justify-center rounded-lg border border-dashed border-line px-4 py-8 text-center">
                        <ImageIcon className="h-6 w-6 text-faint" />
                        <p className="mt-2 text-sm font-medium text-ink">
                          No images for “{query}”
                        </p>
                        <p className="mt-1 text-xs text-muted">
                          Try an English word, simpler term, or upload your own.
                        </p>
                        <button
                          type="button"
                          onClick={() => setTab("upload")}
                          className="mt-3 rounded-md border border-line px-3 py-1.5 text-xs font-medium text-ink hover:bg-raised"
                        >
                          Upload instead
                        </button>
                      </div>
                    ) : status === "error" ? (
                      <div className="col-span-full flex flex-col items-center justify-center rounded-lg border border-dashed border-line px-4 py-8 text-center">
                        <AlertCircle className="h-6 w-6 text-rose" />
                        <p className="mt-2 text-sm font-medium text-ink">{errorMsg}</p>
                        <div className="mt-3 flex gap-2">
                          <button
                            type="button"
                            onClick={() => {
                              clearWikimediaCache(query);
                              void runSearch(query);
                            }}
                            className="inline-flex items-center gap-1.5 rounded-md bg-raised px-3 py-1.5 text-xs font-medium text-ink hover:bg-line"
                          >
                            <RotateCw className="h-3 w-3" />
                            Retry
                          </button>
                          <button
                            type="button"
                            onClick={() => setTab("upload")}
                            className="rounded-md border border-line px-3 py-1.5 text-xs font-medium text-ink hover:bg-raised"
                          >
                            Upload instead
                          </button>
                        </div>
                      </div>
                    ) : (
                      <div className="col-span-full flex flex-col items-center justify-center rounded-lg border border-dashed border-line px-4 py-8 text-center">
                        <Search className="h-6 w-6 text-cyan" />
                        <p className="mt-2 text-sm font-medium text-ink">Find an image by name</p>
                        <p className="mt-1 text-xs text-muted">
                          Enter a search term above or pick a chip from the card.
                        </p>
                      </div>
                    )}
              </div>
            </div>
          ) : (
            <div>
              <div
                role="button"
                tabIndex={0}
                onClick={() => fileRef.current?.click()}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    fileRef.current?.click();
                  }
                }}
                onDragOver={(e) => {
                  e.preventDefault();
                  setDragging(true);
                }}
                onDragLeave={() => setDragging(false)}
                onDrop={(e) => {
                  e.preventDefault();
                  setDragging(false);
                  const file = e.dataTransfer.files[0];
                  if (file) void handleUploadFile(file);
                }}
                className={cn(
                  "flex min-h-[210px] cursor-pointer flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed p-5 text-center transition-colors",
                  dragging
                    ? "border-cyan bg-cyan/5"
                    : "border-line bg-bg/40 hover:border-faint",
                )}
              >
                {uploading ? (
                  <>
                    <Loader2 className="h-7 w-7 animate-spin text-cyan" />
                    <p className="text-sm font-medium text-ink">Uploading image…</p>
                  </>
                ) : selected?.imageStorageId ? (
                  <>
                    <img
                      src={selected.imageUrl}
                      alt={selected.imageAlt ?? "Uploaded preview"}
                      className="max-h-32 rounded-lg border border-line object-contain"
                    />
                    <p className="text-sm font-medium text-ink">{selected.imageAlt}</p>
                    <p className="font-mono text-[11px] text-faint">
                      click or drop to replace
                    </p>
                  </>
                ) : (
                  <>
                    <span className="grid h-11 w-11 place-items-center rounded-xl bg-raised text-muted">
                      <Upload className="h-5 w-5" />
                    </span>
                    <p className="text-sm font-medium text-ink">
                      Drop an image, paste <span className="font-mono text-xs">⌘V</span>, or{" "}
                      <span className="text-cyan underline underline-offset-2">browse</span>
                    </p>
                    <p className="font-mono text-[11px] text-faint">
                      png · jpg · webp · gif · up to 5 MB
                    </p>
                  </>
                )}
              </div>
              <input
                ref={fileRef}
                type="file"
                accept="image/png,image/jpeg,image/webp,image/gif"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) void handleUploadFile(file);
                  e.target.value = "";
                }}
              />
              {uploadError ? <p className="mt-2 text-xs text-rose">{uploadError}</p> : null}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex flex-wrap items-center gap-3 rounded-b-2xl border-t border-line bg-bg/40 px-5 py-3.5">
          <div className="flex min-w-0 flex-1 items-center gap-2.5">
            {selected ? (
              <>
                <img
                  src={selected.imageUrl}
                  alt={selected.imageAlt ?? ""}
                  className="h-10 w-10 shrink-0 rounded-md border border-line object-cover"
                />
                <div className="min-w-0">
                  <div className="truncate text-sm text-ink">{selected.imageAlt ?? "Selected"}</div>
                  {selected.imageCredit ? (
                    <div className="truncate font-mono text-[10px] text-faint">
                      {selected.imageCredit}
                    </div>
                  ) : null}
                </div>
                <button
                  type="button"
                  onClick={() => setSelected(null)}
                  aria-label="Remove selected image"
                  className="grid h-7 w-7 shrink-0 place-items-center rounded-md text-faint hover:bg-rose/10 hover:text-rose"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </>
            ) : (
              <span className="text-sm text-faint">No image selected</span>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="h-9 rounded-lg border border-line px-3.5 text-sm font-medium text-ink hover:bg-raised"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={!selected && !initialImage}
            onClick={() => {
              onApply(selected);
              onClose();
            }}
            className="h-9 rounded-lg bg-cyan px-4 text-sm font-semibold text-onaccent hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-40"
          >
            {selected ? "Use image" : initialImage ? "Remove image" : "Use image"}
          </button>
        </div>
      </div>
    </div>
  );
}
