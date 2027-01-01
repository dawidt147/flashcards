"use client";

import { createContext, useCallback, useContext, useState, ReactNode } from "react";

type ModalId = "new-folder" | "add-flashcard" | "command-palette" | "shortcuts" | null;
type ModalOptions = {
  parentSlug?: string | null;
  courseId?: string;
};

type ModalContextValue = {
  activeModal: ModalId;
  modalOptions: ModalOptions;
  openModal: (id: NonNullable<ModalId>, options?: ModalOptions) => void;
  closeModal: () => void;
};

const ModalContext = createContext<ModalContextValue | null>(null);

export function ModalProvider({ children }: { children: ReactNode }) {
  const [activeModal, setActiveModal] = useState<ModalId>(null);
  const [modalOptions, setModalOptions] = useState<ModalOptions>({});

  const openModal = useCallback(
    (id: NonNullable<ModalId>, options?: ModalOptions) => {
      setModalOptions(options ?? {});
      setActiveModal(id);
    },
    [],
  );
  const closeModal = useCallback(() => {
    setActiveModal(null);
    setModalOptions({});
  }, []);

  const value = {
    activeModal,
    modalOptions,
    openModal,
    closeModal,
  };

  return (
    <ModalContext.Provider value={value}>{children}</ModalContext.Provider>
  );
}

export function useModal() {
  const ctx = useContext(ModalContext);
  if (!ctx) throw new Error("useModal must be used inside ModalProvider");
  return ctx;
}
