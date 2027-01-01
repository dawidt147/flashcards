import type { MutationCtx, QueryCtx } from "./_generated/server";
import type { Doc, Id } from "./_generated/dataModel";

const SERVER_SUBJECT = "nextjs-server";
const SERVER_EMAIL = "server@kernel.local";

export type AuthCtx = QueryCtx | MutationCtx;

export async function requireAuth(ctx: AuthCtx) {
  const identity = await ctx.auth.getUserIdentity();
  if (!identity) {
    throw new Error("Not authenticated");
  }
  return identity;
}

export function isServerIdentity(identity: { subject: string; email?: string | null }) {
  return identity.subject === SERVER_SUBJECT && identity.email === SERVER_EMAIL;
}

/**
 * Restricts sensitive system/auth functions (e.g. password-hash lookups, signup, activation)
 * strictly to the trusted Next.js server JWT (`kernel-server`).
 */
export async function requireServer(ctx: AuthCtx) {
  const identity = await requireAuth(ctx);
  if (!isServerIdentity(identity)) {
    throw new Error("Forbidden");
  }
  return identity;
}

/**
 * Allows either the trusted Next.js server (`kernel-server`) or an authenticated
 * web/mobile user acting strictly on their own `targetUserId`.
 */
export async function requireServerOrUser(ctx: AuthCtx, targetUserId: Id<"users">) {
  const identity = await requireAuth(ctx);
  if (isServerIdentity(identity)) {
    return identity;
  }
  if (identity.subject !== targetUserId) {
    throw new Error("Forbidden");
  }
  return identity;
}

export async function requireCourseAccess(
  ctx: AuthCtx,
  courseId: Id<"courses">,
  options?: { write?: boolean },
): Promise<Doc<"courses"> | null> {
  const identity = await requireAuth(ctx);
  const course = await ctx.db.get("courses", courseId);
  if (!course) {
    return null;
  }

  if (isServerIdentity(identity) || course.authorId === identity.subject) {
    return course;
  }

  if (!options?.write && course.visibility === "public") {
    return course;
  }

  throw new Error("Forbidden");
}

export async function requireTaxonomyAccess(
  ctx: AuthCtx,
  taxonomyId: Id<"taxonomies">,
): Promise<Doc<"taxonomies"> | null> {
  const identity = await requireAuth(ctx);
  const taxonomy = await ctx.db.get("taxonomies", taxonomyId);
  if (!taxonomy) {
    return null;
  }

  if (isServerIdentity(identity) || taxonomy.authorId === identity.subject) {
    return taxonomy;
  }

  throw new Error("Forbidden");
}
