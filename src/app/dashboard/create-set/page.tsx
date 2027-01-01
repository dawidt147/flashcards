import { Suspense } from "react";
import { auth } from "@/root/auth";
import { EditorScreen } from "@/features/editor/editor-screen";
import { getUserMeta } from "@/lib/convex/userMeta";
import { getTaxonomiesByAuthorId } from "@/lib/convex/taxonomies";
import { getUserByEmail } from "@/lib/convex/users";
import { languageSchema, type Language } from "@/types/interfaces";

function languageOr(value: string | undefined, fallback: Language): Language {
  const parsed = languageSchema.safeParse(value);
  return parsed.success ? parsed.data : fallback;
}

export default async function CreateNewSetPage() {
  const session = await auth();
  const email = session?.user?.email ?? "";
  const user = email ? await getUserByEmail(email) : null;
  const [folders, native, learning] = user
    ? await Promise.all([
        getTaxonomiesByAuthorId(user._id, "folder"),
        getUserMeta(user._id, "nativeLanguage"),
        getUserMeta(user._id, "learningLanguage"),
      ])
    : [[], null, null];

  return (
    <Suspense>
      <EditorScreen
        mode="create"
        title=""
        description=""
        visibility="private"
        termLanguage={languageOr(learning?.value, "polish")}
        definitionLanguage={languageOr(native?.value, "english")}
        folderSlug={null}
        folders={folders.map((folder) => ({
          slug: folder.slug,
          title: folder.title,
          parentSlug: folder.parentId
            ? (folders.find((f) => f._id === folder.parentId)?.slug ?? null)
            : null,
        }))}
        cards={[
          { id: "draft-1", term: "", definition: "" },
          { id: "draft-2", term: "", definition: "" },
        ]}
      />
    </Suspense>
  );
}
