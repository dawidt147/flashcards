"use client";

import { useEffect, useId, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  Check,
  Image as ImageIcon,
  Layers,
  Loader2,
  RotateCw,
  Search,
  Upload,
  X,
} from "lucide-react";
import {
  listQuickCardSets,
  quickAddFlashcard,
  type QuickCardSetOption,
} from "@/lib/actions/quick-card";
import {
  clearWikimediaCache,
  searchWikimediaImages,
  type WikimediaImageResult,
} from "@/lib/media/wikimedia";
import { useToast } from "@/providers/ToastProvider";
import { cn } from "@/lib/ui/cn";

type PickedImage = {
  url: string;
  storageId?: string;
  name: string;
  credit: string;
};

type AddFlashcardModalProps = {
  open: boolean;
  defaultCourseId?: string;
  onClose: () => void;
};

export function AddFlashcardModal({
  open,
  defaultCourseId,
  onClose,
}: AddFlashcardModalProps) {
  const titleId = useId();
  const router = useRouter();
  const { toast } = useToast();

  const [sets, setSets] = useState<QuickCardSetOption[]>([]);
  const [loadingSets, setLoadingSets] = useState(false);
  const [courseId, setCourseId] = useState(defaultCourseId ?? "");
  const [front, setFront] = useState("");
  const [back, setBack] = useState("");
  const [example, setExample] = useState("");
  const [addAnother, setAddAnother] = useState(false);
  const [addedCount, setAddedCount] = useState(0);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  // Image picker state
  const [tab, setTab] = useState<"search" | "upload">("search");
  const [source, setSource] = useState<"back" | "front">("back");
  const [autoSearch, setAutoSearch] = useState(true);
  const [manualQuery, setManualQuery] = useState(false);
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<WikimediaImageResult[]>([]);
  const [searchStatus, setSearchStatus] = useState<"idle" | "loading" | "results" | "empty" | "error">("idle");
  const [searchError, setSearchError] = useState("");
  const [picked, setPicked] = useState<PickedImage | null>(null);
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [dragging, setDragging] = useState(false);

  const frontRef = useRef<HTMLInputElement | null>(null);
  const fileRef = useRef<HTMLInputElement | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    if (!open) return;
    let active = true;
    setLoadingSets(true);
    setAddedCount(0);
    setFormError(null);
    void listQuickCardSets().then((list) => {
      if (!active) return;
      setSets(list);
      setCourseId((prev) => {
        if (defaultCourseId && list.some((s) => s.id === defaultCourseId)) return defaultCourseId;
        if (prev && list.some((s) => s.id === prev)) return prev;
        return list[0]?.id ?? "";
      });
      setLoadingSets(false);
    });

    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    setTimeout(() => frontRef.current?.focus(), 40);

    return () => {
      active = false;
      document.body.style.overflow = prevOverflow;
      abortRef.current?.abort();
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, [open, defaultCourseId]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !saving) onClose();
    };
    const onPaste = (e: ClipboardEvent) => {
      const item = Array.from(e.clipboardData?.items ?? []).find((i) =>
        i.type.startsWith("image/"),
      );
      if (item) {
        e.preventDefault();
        setTab("upload");
        const file = item.getAsFile();
        if (file) void handleUploadFile(file);
      }
    };
    window.addEventListener("keydown", onKey);
    window.addEventListener("paste", onPaste);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("paste", onPaste);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, saving]);

  async function runSearch(rawQ: string) {
    const q = rawQ.trim();
    abortRef.current?.abort();
    if (!q) {
      setResults([]);
      setSearchStatus("idle");
      return;
    }
    const ctrl = new AbortController();
    abortRef.current = ctrl;
    setSearchStatus("loading");
    setSearchError("");
    try {
      const found = await searchWikimediaImages(q, ctrl.signal);
      if (abortRef.current !== ctrl) return;
      setResults(found);
      setSearchStatus(found.length > 0 ? "results" : "empty");
    } catch (err) {
      if (abortRef.current !== ctrl) return;
      setSearchStatus("error");
      setSearchError(
        err instanceof Error && err.name === "AbortError"
          ? "Image search timed out."
          : "Couldn’t reach image search.",
      );
    }
  }

  function scheduleSearch(nextQ: string) {
    if (timerRef.current) clearTimeout(timerRef.current);
    timerRef.current = setTimeout(() => {
      void runSearch(nextQ);
    }, 600);
  }

  function handleFrontChange(val: string) {
    setFront(val);
    setFormError(null);
    if (autoSearch && !manualQuery && source === "front") {
      setQuery(val);
      scheduleSearch(val);
    }
  }

  function handleBackChange(val: string) {
    setBack(val);
    setFormError(null);
    if (autoSearch && !manualQuery && source === "back") {
      setQuery(val);
      scheduleSearch(val);
    }
  }

  async function handleUploadFile(file: File) {
    if (!/^image\/(png|jpe?g|webp|gif)$/.test(file.type)) {
      setUploadError("Unsupported format. Use PNG, JPG, WebP, or GIF.");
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
      setPicked({
        url: data.url,
        storageId: data.storageId,
        name: file.name || "pasted-image.png",
        credit: "Uploaded image",
      });
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : "Upload failed.");
    } finally {
      setUploading(false);
    }
  }

  function resetCardFields() {
    setFront("");
    setBack("");
    setExample("");
    setPicked(null);
    setManualQuery(false);
    setQuery("");
    setResults([]);
    setSearchStatus("idle");
    setUploadError(null);
    setFormError(null);
  }

  async function handleSubmit() {
    if (saving) return;
    const selectedSet = sets.find((s) => s.id === courseId);
    if (!selectedSet) {
      setFormError("Create a flashcard set first before adding a card.");
      return;
    }
    if (!front.trim() || !back.trim()) {
      setFormError("Add both front and back text.");
      return;
    }
    setSaving(true);
    setFormError(null);
    try {
      const res = await quickAddFlashcard({
        courseId: selectedSet.id,
        term: front.trim(),
        definition: back.trim(),
        termExample: example.trim() || undefined,
        termLanguage: selectedSet.termLanguage,
        definitionLanguage: selectedSet.definitionLanguage,
        ...(picked
          ? {
              imageUrl: picked.url,
              imageStorageId: picked.storageId,
              imageAlt: picked.name,
              imageCredit: picked.credit,
            }
          : {}),
      });
      if (!res.ok) {
        setFormError(res.error);
        return;
      }
      setAddedCount((c) => c + 1);
      toast(
        `“${front.trim()}” added to ${res.setTitle}${picked ? " with image" : ""}`,
        "mint",
      );
      router.refresh();
      if (addAnother) {
        resetCardFields();
        frontRef.current?.focus();
      } else {
        resetCardFields();
        onClose();
      }
    } finally {
      setSaving(false);
    }
  }

  if (!open) return null;

  const selectedSet = sets.find((s) => s.id === courseId) ?? null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-[2px]"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget && !saving) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        onKeyDown={(e) => {
          if ((e.metaKey || e.ctrlKey) && e.key === "Enter") {
            e.preventDefault();
            void handleSubmit();
          }
        }}
        className="flex max-h-[calc(100vh-2rem)] w-full max-w-[760px] flex-col rounded-2xl border border-line bg-surface shadow-2xl shadow-black/40"
      >
        {/* Header */}
        <div className="flex h-16 shrink-0 items-center gap-3 border-b border-line px-5 sm:px-6">
          <span className="grid h-9 w-9 place-items-center rounded-lg bg-cyan/10 text-cyan">
            <Layers className="h-4 w-4" />
          </span>
          <div className="min-w-0 flex-1">
            <h2 id={titleId} className="font-semibold leading-tight tracking-tight text-ink">
              Add flashcard
            </h2>
            <div className="mt-0.5 flex items-center gap-1.5 font-mono text-[11px] text-faint">
              <span>to</span>
              {loadingSets ? (
                <span>loading sets…</span>
              ) : sets.length === 0 ? (
                <span className="text-amber">No sets yet</span>
              ) : (
                <select
                  aria-label="Target flashcard set"
                  value={courseId}
                  onChange={(e) => setCourseId(e.target.value)}
                  className="max-w-[260px] truncate rounded bg-transparent font-mono text-[11px] text-mint focus:outline-none"
                >
                  {sets.map((set) => (
                    <option key={set.id} value={set.id} className="bg-surface text-ink">
                      {set.title} ({set.termCount})
                    </option>
                  ))}
                </select>
              )}
            </div>
          </div>
          {addedCount > 0 ? (
            <span className="font-mono text-[11px] text-mint">{addedCount} added</span>
          ) : null}
          <button
            type="button"
            disabled={saving}
            onClick={onClose}
            aria-label="Close"
            className="grid h-8 w-8 place-items-center rounded-md text-faint hover:bg-raised hover:text-ink"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 space-y-5 overflow-y-auto p-5 sm:p-6">
          {formError ? (
            <p className="rounded-lg border border-rose/30 bg-rose/10 px-3.5 py-2 text-xs text-rose">
              {formError}
            </p>
          ) : null}

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="afc-front" className="flex items-center gap-2 text-sm font-medium">
                Front
                <span className="rounded border border-mint/30 px-1.5 font-mono text-[10px] uppercase text-mint">
                  {selectedSet?.termLanguage === "english" ? "EN" : "PL"}
                </span>
              </label>
              <input
                ref={frontRef}
                id="afc-front"
                type="text"
                autoComplete="off"
                value={front}
                onChange={(e) => handleFrontChange(e.target.value)}
                placeholder="e.g. jabłko"
                className="mt-1.5 h-11 w-full rounded-lg border border-line bg-bg px-3.5 text-[15px] text-ink placeholder:text-faint focus:border-cyan/60 focus:outline-none focus:ring-2 focus:ring-cyan/15"
              />
            </div>

            <div>
              <label htmlFor="afc-back" className="flex items-center gap-2 text-sm font-medium">
                Back
                <span className="rounded border border-line px-1.5 font-mono text-[10px] uppercase text-muted">
                  {selectedSet?.definitionLanguage === "polish" ? "PL" : "EN"}
                </span>
              </label>
              <input
                id="afc-back"
                type="text"
                autoComplete="off"
                value={back}
                onChange={(e) => handleBackChange(e.target.value)}
                placeholder="e.g. apple"
                className="mt-1.5 h-11 w-full rounded-lg border border-line bg-bg px-3.5 text-[15px] text-ink placeholder:text-faint focus:border-cyan/60 focus:outline-none focus:ring-2 focus:ring-cyan/15"
              />
            </div>
          </div>

          <div>
            <label htmlFor="afc-example" className="text-sm font-medium">
              Example or note <span className="font-normal text-faint">· optional</span>
            </label>
            <textarea
              id="afc-example"
              rows={2}
              value={example}
              onChange={(e) => setExample(e.target.value)}
              placeholder="Optional example sentence or study note…"
              className="mt-1.5 w-full resize-none rounded-lg border border-line bg-bg px-3.5 py-2.5 text-[15px] text-ink placeholder:text-faint focus:border-cyan/60 focus:outline-none focus:ring-2 focus:ring-cyan/15"
            />
          </div>

          {/* Image picker */}
          <div>
            <div className="flex flex-wrap items-center gap-3">
              <span className="text-sm font-medium">
                Image <span className="font-normal text-faint">· optional</span>
              </span>
              <div className="ml-auto flex h-9 rounded-lg border border-line p-0.5 text-xs font-medium">
                <button
                  type="button"
                  onClick={() => setTab("search")}
                  className={cn(
                    "flex items-center gap-1.5 rounded-md px-3",
                    tab === "search" ? "bg-raised text-ink" : "text-muted hover:text-ink",
                  )}
                >
                  <Search className="h-3 w-3" />
                  Search by name
                </button>
                <button
                  type="button"
                  onClick={() => setTab("upload")}
                  className={cn(
                    "flex items-center gap-1.5 rounded-md px-3",
                    tab === "upload" ? "bg-raised text-ink" : "text-muted hover:text-ink",
                  )}
                >
                  <Upload className="h-3 w-3" />
                  Upload
                </button>
              </div>
            </div>

            {tab === "search" ? (
              <div className="mt-3">
                <div className="flex gap-2">
                  <div className="relative flex-1">
                    <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-faint" />
                    <input
                      type="text"
                      value={query}
                      onChange={(e) => {
                        setManualQuery(true);
                        setQuery(e.target.value);
                      }}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") {
                          e.preventDefault();
                          void runSearch(query);
                        }
                      }}
                      placeholder="Search images…"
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
                  {(["back", "front"] as const).map((s) => {
                    const val = (s === "back" ? back : front).trim();
                    const on = source === s && !manualQuery;
                    return (
                      <button
                        key={s}
                        type="button"
                        onClick={() => {
                          setSource(s);
                          setManualQuery(false);
                          setQuery(val);
                          void runSearch(val);
                        }}
                        className={cn(
                          "max-w-[160px] truncate rounded border px-2 py-0.5",
                          on
                            ? "border-cyan/50 bg-cyan/10 text-cyan"
                            : "border-line text-muted hover:text-ink",
                        )}
                      >
                        {s} · {val || "—"}
                      </button>
                    );
                  })}
                  <button
                    type="button"
                    role="switch"
                    aria-checked={autoSearch}
                    onClick={() => setAutoSearch((v) => !v)}
                    className="ml-1 flex items-center gap-1.5 hover:text-ink"
                  >
                    <span
                      className={cn(
                        "relative h-4 w-7 rounded-full border transition-colors",
                        autoSearch
                          ? "border-cyan/60 bg-cyan/20"
                          : "border-line bg-raised",
                      )}
                    >
                      <span
                        className={cn(
                          "absolute top-[2px] h-2.5 w-2.5 rounded-full transition-all",
                          autoSearch ? "left-[14px] bg-cyan" : "left-[2px] bg-faint",
                        )}
                      />
                    </span>
                    auto
                  </button>
                  <span className="ml-auto hidden sm:inline">via Wikimedia Commons</span>
                </div>

                <div className="mt-3 grid min-h-[168px] grid-cols-4 gap-2 sm:grid-cols-6">
                  {searchStatus === "loading"
                    ? Array.from({ length: 12 }).map((_, i) => (
                        <div key={i} className="aspect-square animate-pulse rounded-lg bg-raised" />
                      ))
                    : searchStatus === "results"
                      ? results.map((item) => {
                          const isPicked = picked?.url === item.thumb;
                          return (
                            <button
                              key={item.id}
                              type="button"
                              onClick={() =>
                                setPicked(
                                  isPicked
                                    ? null
                                    : {
                                        url: item.thumb,
                                        name: item.name,
                                        credit: item.credit,
                                      },
                                )
                              }
                              title={`${item.name} · ${item.license}`}
                              className={cn(
                                "group relative aspect-square overflow-hidden rounded-lg border bg-raised",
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
                            </button>
                          );
                        })
                      : searchStatus === "empty" ? (
                        <div className="col-span-full flex flex-col items-center justify-center rounded-lg border border-dashed border-line py-6 text-center">
                          <ImageIcon className="h-5 w-5 text-faint" />
                          <p className="mt-1.5 text-sm font-medium text-ink">
                            No images for “{query}”
                          </p>
                          <button
                            type="button"
                            onClick={() => setTab("upload")}
                            className="mt-2 rounded-md border border-line px-3 py-1 text-xs font-medium text-ink hover:bg-raised"
                          >
                            Upload instead
                          </button>
                        </div>
                      ) : searchStatus === "error" ? (
                        <div className="col-span-full flex flex-col items-center justify-center rounded-lg border border-dashed border-line py-6 text-center">
                          <AlertCircle className="h-5 w-5 text-rose" />
                          <p className="mt-1.5 text-sm font-medium text-ink">{searchError}</p>
                          <button
                            type="button"
                            onClick={() => {
                              clearWikimediaCache(query);
                              void runSearch(query);
                            }}
                            className="mt-2 inline-flex items-center gap-1 rounded-md bg-raised px-3 py-1 text-xs font-medium text-ink"
                          >
                            <RotateCw className="h-3 w-3" />
                            Retry
                          </button>
                        </div>
                      ) : (
                        <div className="col-span-full flex flex-col items-center justify-center rounded-lg border border-dashed border-line py-6 text-center">
                          <Search className="h-5 w-5 text-cyan" />
                          <p className="mt-1.5 text-sm font-medium text-ink">
                            Find an image by name
                          </p>
                          <p className="mt-0.5 text-xs text-muted">
                            Type the front or back of the card and suggestions appear automatically.
                          </p>
                        </div>
                      )}
                </div>
              </div>
            ) : (
              <div className="mt-3">
                <div
                  role="button"
                  tabIndex={0}
                  onClick={() => fileRef.current?.click()}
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
                    "flex min-h-[190px] cursor-pointer flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed p-4 text-center transition-colors",
                    dragging
                      ? "border-cyan bg-cyan/5"
                      : "border-line bg-bg/40 hover:border-faint",
                  )}
                >
                  {uploading ? (
                    <Loader2 className="h-6 w-6 animate-spin text-cyan" />
                  ) : picked?.storageId ? (
                    <>
                      <img
                        src={picked.url}
                        alt={picked.name}
                        className="max-h-28 rounded-lg border border-line object-contain"
                      />
                      <span className="text-sm font-medium text-ink">{picked.name}</span>
                    </>
                  ) : (
                    <>
                      <Upload className="h-5 w-5 text-muted" />
                      <p className="text-sm font-medium text-ink">
                        Drop an image, paste <span className="font-mono text-xs">⌘V</span>, or{" "}
                        <span className="text-cyan underline">browse</span>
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
        </div>

        {/* Footer */}
        <div className="flex flex-wrap items-center gap-3 rounded-b-2xl border-t border-line bg-bg/40 px-5 py-4 sm:px-6">
          <div className="flex min-w-0 flex-1 items-center gap-2.5">
            {picked ? (
              <>
                <img
                  src={picked.url}
                  alt={picked.name}
                  className="h-10 w-10 shrink-0 rounded-md border border-line object-cover"
                />
                <div className="min-w-0">
                  <div className="max-w-[220px] truncate text-sm text-ink">{picked.name}</div>
                  <div className="max-w-[220px] truncate font-mono text-[10px] text-faint">
                    {picked.credit}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setPicked(null)}
                  aria-label="Remove image"
                  className="grid h-7 w-7 shrink-0 place-items-center rounded-md text-faint hover:bg-rose/10 hover:text-rose"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </>
            ) : (
              <span className="text-sm text-faint">No image</span>
            )}
          </div>

          <label className="flex cursor-pointer items-center gap-2 text-sm text-muted">
            <input
              type="checkbox"
              checked={addAnother}
              onChange={(e) => setAddAnother(e.target.checked)}
              className="h-4 w-4 rounded accent-[rgb(var(--cyan))]"
            />
            Add another
          </label>
          <button
            type="button"
            disabled={saving}
            onClick={onClose}
            className="h-10 rounded-lg border border-line px-4 text-sm font-medium text-ink hover:bg-raised"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={saving || !front.trim() || !back.trim() || !selectedSet}
            onClick={() => void handleSubmit()}
            className="inline-flex h-10 items-center gap-2 rounded-lg bg-cyan px-4 text-sm font-semibold text-onaccent hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-40"
          >
            {saving ? "Adding…" : "Add card"}
            <kbd className="rounded bg-onaccent/15 px-1.5 py-0.5 font-mono text-[10px] font-medium">
              ⌘↵
            </kbd>
          </button>
        </div>
      </div>
    </div>
  );
}
