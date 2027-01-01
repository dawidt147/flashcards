import { NextResponse } from "next/server";
import { auth } from "@/root/auth";
import { api } from "@/root/convex/_generated/api";
import type { Id } from "@/root/convex/_generated/dataModel";
import { getConvexClient } from "@/lib/convex/client";

const ALLOWED_TYPES = new Set(["image/png", "image/jpeg", "image/webp", "image/gif"]);
const MAX_BYTES = 5 * 1024 * 1024;

export async function POST(request: Request) {
  const session = await auth();
  if (!session?.user?.email) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const formData = await request.formData();
    const file = formData.get("file");
    if (!(file instanceof File)) {
      return NextResponse.json({ error: "Image file is required." }, { status: 400 });
    }
    if (!ALLOWED_TYPES.has(file.type)) {
      return NextResponse.json(
        { error: "Unsupported format. Use PNG, JPG, WebP, or GIF." },
        { status: 400 },
      );
    }
    if (file.size > MAX_BYTES) {
      return NextResponse.json(
        { error: "Image is too large. Maximum size is 5 MB." },
        { status: 400 },
      );
    }

    const client = getConvexClient();
    const uploadUrl = await client.mutation(api.media.generateUploadUrl, {});
    const uploadRes = await fetch(uploadUrl, {
      method: "POST",
      headers: { "Content-Type": file.type },
      body: await file.arrayBuffer(),
    });

    if (!uploadRes.ok) {
      return NextResponse.json({ error: "Upload to storage failed." }, { status: 502 });
    }

    const { storageId } = (await uploadRes.json()) as { storageId?: string };
    if (!storageId) {
      return NextResponse.json({ error: "Missing storageId." }, { status: 502 });
    }

    const resolved = await client.mutation(api.media.resolveStorageUrl, {
      storageId: storageId as Id<"_storage">,
    });

    return NextResponse.json({
      url: resolved.url,
      storageId: resolved.storageId,
    });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Upload failed." },
      { status: 500 },
    );
  }
}
