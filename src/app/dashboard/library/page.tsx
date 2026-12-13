import { Suspense } from "react";
import { auth } from "@/root/auth";
import { LibraryScreen } from "@/features/library/library-screen";
import { getAuthorLibrary } from "@/lib/convex/library";
import { getUserByEmail } from "@/lib/convex/users";

export default async function LibraryDashboardPage() {
  const session = await auth();
  const email = session?.user?.email ?? "";
  const user = email ? await getUserByEmail(email) : null;
  const library = user?._id
    ? await getAuthorLibrary(user._id)
    : { folders: [], sets: [] };

  return (
    <Suspense>
      <LibraryScreen folders={library.folders} sets={library.sets} />
    </Suspense>
  );
}
