import { auth } from "@/root/auth";
import { NoteEditor } from "@/features/notes/note-editor";
import { getAuthorLibrary } from "@/lib/convex/library";
import { getUserByEmail } from "@/lib/convex/users";

export default async function NewNotePage() {
  const session = await auth();
  const email = session?.user?.email ?? "";
  const user = email ? await getUserByEmail(email) : null;
  const library = user?._id ? await getAuthorLibrary(user._id) : { folders: [], sets: [] };

  return (
    <NoteEditor
      title=""
      titleSecondary=""
      primaryLanguage="english"
      secondaryLanguage="polish"
      folderSlug={null}
      tags={[]}
      folders={library.folders}
      paragraphs={[]}
    />
  );
}
