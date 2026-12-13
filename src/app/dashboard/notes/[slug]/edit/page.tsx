import { notFound } from "next/navigation";
import { auth } from "@/root/auth";
import { NoteEditor } from "@/features/notes/note-editor";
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
  const note = user?._id ? await getNoteByAuthorAndSlug(user._id, slug) : null;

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
      paragraphs={note.paragraphs}
    />
  );
}
