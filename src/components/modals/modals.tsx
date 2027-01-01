"use client";

import ModalNewFolder from "@/components/modals/new-folder";
import { useModal } from "@/providers/ModalProvider";
import type { Folder } from "@/types/interfaces";

const Modals = ({ folders }: { folders: Folder[] }) => {
  const { activeModal, modalOptions, closeModal } = useModal();
  return (
    <div className="modals-list z-50">
      {activeModal === "new-folder" && (
        <ModalNewFolder
          folders={folders}
          defaultParentSlug={modalOptions.parentSlug ?? null}
          onClose={closeModal}
        />
      )}
    </div>
  );
};

export default Modals;
