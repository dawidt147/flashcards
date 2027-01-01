"use client";

import { useRef, useState } from "react";
import { CheckCircle2, Loader2, Upload } from "lucide-react";
import { cn } from "@/lib/ui/cn";

export type CoverPresetId = "grid" | "wave" | "nodes" | "hex" | "code" | "dots" | "upload";

export const COVER_PRESETS: Array<{ id: Exclude<CoverPresetId, "upload">; name: string }> = [
  { id: "grid", name: "Grid" },
  { id: "wave", name: "Waveform" },
  { id: "nodes", name: "Knowledge graph" },
  { id: "hex", name: "Molecule" },
  { id: "code", name: "Syntax" },
  { id: "dots", name: "Dot field" },
];

export function SetCoverArt({
  preset = "grid",
  imageUrl,
  className,
}: {
  preset?: string;
  imageUrl?: string | null;
  className?: string;
}) {
  if (preset === "upload" && imageUrl) {
    return (
      <img
        src={imageUrl}
        alt="Set cover"
        className={cn("h-full w-full object-cover", className)}
      />
    );
  }

  return (
    <svg
      viewBox="0 0 160 90"
      preserveAspectRatio="xMidYMid slice"
      className={cn("h-full w-full", className)}
      aria-hidden="true"
    >
      {preset === "wave" ? (
        <>
          <rect width="160" height="90" fill="rgb(var(--violet))" fillOpacity="0.08" />
          {Array.from({ length: 28 }).map((_, i) => {
            const h = 8 + Math.abs(Math.sin(i * 0.7)) * 48;
            return (
              <rect
                key={i}
                x={8 + i * 5.2}
                y={45 - h / 2}
                width="2.4"
                height={h}
                rx="1.2"
                fill="rgb(var(--violet))"
                fillOpacity="0.7"
              />
            );
          })}
        </>
      ) : preset === "nodes" ? (
        <>
          <rect width="160" height="90" fill="rgb(var(--cyan))" fillOpacity="0.08" />
          <g stroke="rgb(var(--muted))" strokeOpacity="0.5">
            <path d="M30 25L80 45L130 20M80 45L60 72M80 45L125 68" />
          </g>
          {[
            [30, 25],
            [80, 45],
            [130, 20],
            [60, 72],
            [125, 68],
          ].map(([x, y], i) => (
            <circle
              key={i}
              cx={x}
              cy={y}
              r={i === 1 ? 8 : 5}
              fill="rgb(var(--surface))"
              stroke="rgb(var(--cyan))"
              strokeWidth="2"
            />
          ))}
        </>
      ) : preset === "hex" ? (
        <>
          <rect width="160" height="90" fill="rgb(var(--rose))" fillOpacity="0.08" />
          <g stroke="rgb(var(--rose))" strokeWidth="2" fill="none">
            <polygon points="80,18 103,31 103,57 80,70 57,57 57,31" />
            <circle cx="80" cy="44" r="13" />
            <path d="M103 31L125 20M57 57L35 68" />
          </g>
        </>
      ) : preset === "code" ? (
        <>
          <rect width="160" height="90" fill="rgb(var(--amber))" fillOpacity="0.08" />
          <text
            x="22"
            y="56"
            fontFamily="ui-monospace, SFMono-Regular, Menlo, monospace"
            fontSize="30"
            fill="rgb(var(--amber))"
          >
            {"{ }"}
          </text>
          {[0, 1, 2].map((i) => (
            <rect
              key={i}
              x="84"
              y={30 + i * 12}
              width={50 - i * 12}
              height="5"
              rx="2.5"
              fill="rgb(var(--amber))"
              fillOpacity={0.7 - i * 0.18}
            />
          ))}
        </>
      ) : preset === "dots" ? (
        <>
          <rect width="160" height="90" fill="rgb(var(--mint))" fillOpacity="0.08" />
          {Array.from({ length: 60 }).map((_, i) => {
            const x = 10 + (i % 12) * 12.5;
            const y = 12 + Math.floor(i / 12) * 16;
            const r = 1 + ((i * 7) % 5) * 0.5;
            return (
              <circle
                key={i}
                cx={x}
                cy={y}
                r={r}
                fill="rgb(var(--mint))"
                fillOpacity={0.25 + ((i * 3) % 7) / 10}
              />
            );
          })}
        </>
      ) : (
        <>
          <rect width="160" height="90" fill="rgb(var(--mint))" fillOpacity="0.08" />
          <g stroke="rgb(var(--mint))" strokeOpacity="0.35">
            {Array.from({ length: 9 }).map((_, i) => (
              <path key={`v-${i}`} d={`M${i * 20} 0V90`} />
            ))}
            {Array.from({ length: 5 }).map((_, i) => (
              <path key={`h-${i}`} d={`M0 ${i * 20 + 5}H160`} />
            ))}
          </g>
          <circle cx="120" cy="45" r="18" stroke="rgb(var(--mint))" strokeWidth="2" fill="none" />
        </>
      )}
    </svg>
  );
}

type CoverPickerProps = {
  preset: string;
  imageUrl?: string;
  onSelectPreset: (preset: string) => void;
  onUploaded: (result: { url: string; storageId: string }) => void;
};

export function CoverPicker({
  preset,
  imageUrl,
  onSelectPreset,
  onUploaded,
}: CoverPickerProps) {
  const fileRef = useRef<HTMLInputElement | null>(null);
  const [dragging, setDragging] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleFile(file: File | undefined) {
    if (!file) return;
    if (!/^image\/(png|jpe?g|webp|gif)$/.test(file.type)) {
      setError("Use PNG, JPG, WebP, or GIF.");
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setError("Maximum cover size is 5 MB.");
      return;
    }

    setError(null);
    setUploading(true);
    try {
      const form = new FormData();
      form.append("file", file);
      const res = await fetch("/api/media/upload", { method: "POST", body: form });
      const data = (await res.json()) as { url?: string; storageId?: string; error?: string };
      if (!res.ok || !data.url || !data.storageId) {
        throw new Error(data.error ?? "Upload failed.");
      }
      onUploaded({ url: data.url, storageId: data.storageId });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Upload failed.");
    } finally {
      setUploading(false);
    }
  }

  return (
    <div>
      <div
        className="grid grid-cols-2 gap-3 sm:grid-cols-4"
        role="radiogroup"
        aria-label="Cover image"
      >
        {COVER_PRESETS.map((item) => {
          const active = preset === item.id;
          return (
            <button
              key={item.id}
              type="button"
              role="radio"
              aria-checked={active}
              onClick={() => onSelectPreset(item.id)}
              className={cn(
                "group overflow-hidden rounded-lg border bg-bg text-left transition-colors",
                active
                  ? "border-cyan ring-2 ring-cyan/30"
                  : "border-line hover:border-faint",
              )}
            >
              <div className="aspect-video">
                <SetCoverArt preset={item.id} />
              </div>
              <div className="flex items-center justify-between px-2.5 py-1.5 text-xs">
                <span className={active ? "text-ink" : "text-muted"}>{item.name}</span>
                {active ? <CheckCircle2 className="h-3.5 w-3.5 text-cyan" /> : null}
              </div>
            </button>
          );
        })}

        <button
          type="button"
          onClick={() => {
            if (imageUrl && preset !== "upload") {
              onSelectPreset("upload");
            } else {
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
            void handleFile(e.dataTransfer.files[0]);
          }}
          className={cn(
            "flex overflow-hidden rounded-lg border transition-colors sm:col-span-2",
            preset === "upload"
              ? "border-cyan ring-2 ring-cyan/30"
              : dragging
                ? "border-cyan bg-cyan/5"
                : "border-dashed border-line hover:border-faint",
          )}
        >
          {imageUrl ? (
            <div className="aspect-video w-1/2 shrink-0">
              <SetCoverArt preset="upload" imageUrl={imageUrl} />
            </div>
          ) : null}
          <div className="flex flex-1 flex-col items-center justify-center gap-1.5 px-3 py-4 text-center">
            <span className="grid h-9 w-9 place-items-center rounded-lg bg-raised text-muted">
              {uploading ? (
                <Loader2 className="h-4 w-4 animate-spin text-cyan" />
              ) : (
                <Upload className="h-4 w-4" />
              )}
            </span>
            <span className="text-sm font-medium text-ink">
              {uploading ? "Uploading…" : imageUrl ? "Replace image" : "Upload your own"}
            </span>
            <span className="font-mono text-[10px] text-faint">drop file or click</span>
          </div>
        </button>
      </div>

      <input
        ref={fileRef}
        type="file"
        accept="image/png,image/jpeg,image/webp,image/gif"
        className="hidden"
        onChange={(e) => {
          void handleFile(e.target.files?.[0]);
          e.target.value = "";
        }}
      />

      {error ? <p className="mt-2 text-xs text-rose">{error}</p> : null}
    </div>
  );
}
