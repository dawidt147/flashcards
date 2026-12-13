import { Suspense } from "react";
import { auth } from "@/root/auth";
import { LibraryScreen } from "@/features/library/library-screen";
import { getAuthorLibrary } from "@/lib/convex/library";
import { listNotesByAuthor } from "@/lib/convex/notes";
import { getUserByEmail } from "@/lib/convex/users";

export default async function LibraryDashboardPage() {
  const session = await auth();
  const email = session?.user?.email ?? "";
  const user = email ? await getUserByEmail(email) : null;
  const [library, notes] = user?._id
    ? await Promise.all([getAuthorLibrary(user._id), listNotesByAuthor(user._id)])
    : [{ folders: [], sets: [] }, []];

  return (
    <Suspense>
      <LibraryScreen folders={library.folders} sets={library.sets} notes={notes} />
    </Suspense>
  );
}
