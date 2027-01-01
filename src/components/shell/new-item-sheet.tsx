"use client";

import { useTranslations } from "next-intl";
import { FolderPlus, NotebookPen, PlusCircle, SquareStack } from "lucide-react";
import { ListRow } from "@/components/ui/list-row";
import { Modal } from "@/components/ui/modal";
import { useIsMobile } from "@/components/shell/use-is-mobile";

type NewItemSheetProps = {
  open: boolean;
  onClose: () => void;
  onAddFlashcard: () => void;
  onCreateSet: () => void;
  onCreateNote: () => void;
  onCreateFolder: () => void;
};

export function NewItemSheet({
  open,
  onClose,
  onAddFlashcard,
  onCreateSet,
  onCreateNote,
  onCreateFolder,
}: NewItemSheetProps) {
  const t = useTranslations("Shell");
  const isMobile = useIsMobile();

  if (!isMobile) {
    return null;
  }

  return (
    <div className="lg:hidden">
      <Modal
        open={open}
        placement="sheet"
        title={t("addToKernel")}
        closeLabel={t("close")}
        onClose={onClose}
      >
        <div className="divide-y divide-line border-t border-line">
          <ListRow icon={<PlusCircle className="h-4 w-4 text-cyan" />} onClick={onAddFlashcard}>
            Add flashcard
          </ListRow>
          <ListRow icon={<SquareStack className="h-4 w-4" />} onClick={onCreateSet}>
            {t("newFlashcardSet")}
          </ListRow>
          <ListRow icon={<NotebookPen className="h-4 w-4" />} onClick={onCreateNote}>
            {t("newNote")}
          </ListRow>
          <ListRow icon={<FolderPlus className="h-4 w-4" />} onClick={onCreateFolder}>
            {t("newFolder")}
          </ListRow>
        </div>
      </Modal>
    </div>
  );
}
