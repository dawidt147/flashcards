import { NoteEditor } from "@/features/notes/note-editor";

export default function NewNotePage() {
  return (
    <NoteEditor
      title=""
      titleSecondary=""
      primaryLanguage="english"
      secondaryLanguage="polish"
      paragraphs={[]}
    />
  );
}
