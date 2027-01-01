"use client";

import { useState } from "react";
import { cn } from "@/lib/ui/cn";

type AvatarSize = "xs" | "sm" | "md" | "lg";

const sizeClass: Record<AvatarSize, string> = {
  xs: "h-[22px] w-[22px] text-[10px]",
  sm: "h-8 w-8 text-xs",
  md: "h-10 w-10 text-sm",
  lg: "h-16 w-16 text-xl",
};

export function UserAvatar({
  src,
  monogram,
  alt = "",
  size = "sm",
  className,
}: {
  src?: string | null;
  monogram: string;
  alt?: string;
  size?: AvatarSize;
  className?: string;
}) {
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  const showImage = Boolean(src) && failedSrc !== src;

  if (showImage && src) {
    return (
      /* eslint-disable-next-line @next/next/no-img-element */
      <img
        src={src}
        alt={alt}
        referrerPolicy="no-referrer"
        onError={() => setFailedSrc(src)}
        className={cn(
          "shrink-0 rounded-full border border-line bg-raised object-cover",
          sizeClass[size],
          className,
        )}
      />
    );
  }

  return (
    <span
      className={cn(
        "grid shrink-0 place-items-center rounded-full bg-raised font-semibold text-ink",
        sizeClass[size],
        className,
      )}
    >
      {monogram}
    </span>
  );
}
