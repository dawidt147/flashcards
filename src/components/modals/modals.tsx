"use client";

import ModalNewFolder from "@/components/modals/new-folder";
import { AddFlashcardModal } from "@/components/modals/add-flashcard-modal";
import { CommandPaletteModal } from "@/components/modals/command-palette-modal";
import { ShortcutsModal } from "@/components/modals/shortcuts-modal";
import { useModal } from "@/providers/ModalProvider";
import type { Folder } from "@/types/interfaces";

const Modals = ({ folders }: { folders: Folder[] }) => {
  const { activeModal, modalOptions, openModal, closeModal } = useModal();
  return (
    <div className="modals-list z-50">
      {activeModal === "new-folder" && (
        <ModalNewFolder
          folders={folders}
          defaultParentSlug={modalOptions.parentSlug ?? null}
          onClose={closeModal}
        />
      )}
      <AddFlashcardModal
        open={activeModal === "add-flashcard"}
        defaultCourseId={modalOptions.courseId}
        onClose={closeModal}
      />
      <CommandPaletteModal
        open={activeModal === "command-palette"}
        onClose={closeModal}
        onAddFlashcard={() => openModal("add-flashcard")}
        onOpenShortcuts={() => openModal("shortcuts")}
      />
      <ShortcutsModal open={activeModal === "shortcuts"} onClose={closeModal} />
    </div>
  );
};

export default Modals;
