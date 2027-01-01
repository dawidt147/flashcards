import { notFound } from "next/navigation";
import { auth } from "@/root/auth";
import { NoteEditor } from "@/features/notes/note-editor";
import { getAuthorLibrary } from "@/lib/convex/library";
import { getNoteByAuthorAndSlug } from "@/lib/convex/notes";
import { getUserByEmail } from "@/lib/convex/users";

type EditNotePageProps = {
  params: Promise<{ slug: string }>;
};

export default async function EditNotePage({ params }: EditNotePageProps) {
  const { slug } = await params;
  const session = await auth();
  const email = session?.user?.email ?? "";
  const user = email ? await getUserByEmail(email) : null;
  const [note, library] = user?._id
    ? await Promise.all([getNoteByAuthorAndSlug(user._id, slug), getAuthorLibrary(user._id)])
    : [null, { folders: [], sets: [] }];

  if (!note) {
    notFound();
  }

  return (
    <NoteEditor
      noteId={note.id}
      title={note.title}
      titleSecondary={note.titleSecondary}
      primaryLanguage={note.primaryLanguage}
      secondaryLanguage={note.secondaryLanguage}
      folderSlug={note.folderSlug ?? null}
      tags={note.tags ?? []}
      folders={library.folders}
      paragraphs={note.paragraphs}
    />
  );
}
