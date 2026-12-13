import { notFound } from "next/navigation";
import { auth } from "@/root/auth";
import { NoteEditor } from "@/features/notes/note-editor";
import { NoteReader } from "@/features/notes/note-reader";
import { getNoteByAuthorAndSlug } from "@/lib/convex/notes";
import { getUserByEmail } from "@/lib/convex/users";

type NotePageProps = {
  params: Promise<{ slug: string }>;
};

export default async function NotePage({ params }: NotePageProps) {
  const { slug } = await params;
  const session = await auth();
  const email = session?.user?.email ?? "";
  const user = email ? await getUserByEmail(email) : null;
  const note = user?._id ? await getNoteByAuthorAndSlug(user._id, slug) : null;

  if (!note) {
    notFound();
  }

  return (
    <>
      <div className="lg:hidden">
        <NoteEditor
          noteId={note.id}
          title={note.title}
          titleSecondary={note.titleSecondary}
          primaryLanguage={note.primaryLanguage}
          secondaryLanguage={note.secondaryLanguage}
          paragraphs={note.paragraphs}
        />
      </div>
      <div className="hidden lg:block">
        <NoteReader
          noteId={note.id}
          title={note.title}
          titleSecondary={note.titleSecondary}
          primaryLanguage={note.primaryLanguage}
          secondaryLanguage={note.secondaryLanguage}
          paragraphs={note.paragraphs}
          readAt={note.readAt}
          editHref={`/dashboard/notes/${note.slug}/edit`}
        />
      </div>
    </>
  );
}
