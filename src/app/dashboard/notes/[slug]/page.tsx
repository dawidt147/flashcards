import { notFound } from "next/navigation";
import { auth } from "@/root/auth";
import { NoteEditor } from "@/features/notes/note-editor";
import { NoteReader } from "@/features/notes/note-reader";
import { getAuthorLibrary } from "@/lib/convex/library";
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
  const [note, library] = user?._id
    ? await Promise.all([getNoteByAuthorAndSlug(user._id, slug), getAuthorLibrary(user._id)])
    : [null, { folders: [], sets: [] }];

  if (!note) {
    notFound();
  }

  const folderTitle = note.folderSlug
    ? (library.folders.find((f) => f.slug === note.folderSlug)?.title ?? null)
    : null;

  return (
    <>
      <div className="lg:hidden">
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
      </div>
      <div className="hidden lg:block">
        <NoteReader
          noteId={note.id}
          title={note.title}
          titleSecondary={note.titleSecondary}
          primaryLanguage={note.primaryLanguage}
          secondaryLanguage={note.secondaryLanguage}
          folderTitle={folderTitle}
          tags={note.tags ?? []}
          paragraphs={note.paragraphs}
          readAt={note.readAt}
          editHref={`/dashboard/notes/${note.slug}/edit`}
        />
      </div>
    </>
  );
}
