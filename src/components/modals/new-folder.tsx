"use client";

import Form from "next/form";
import { useActionState, useEffect, startTransition, useId } from "react";
import { useTranslations } from "next-intl";
import { CircleAlert } from "lucide-react";
import { createFolder } from "@/lib/actions/taxonomies";
import { Button } from "@/components/ui/button";
import { Modal } from "@/components/ui/modal";
import { TextField } from "@/components/ui/text-field";

type ModalNewFolderProps = {
  onClose: () => void;
};

const ModalNewFolder = ({ onClose }: ModalNewFolderProps) => {
  const t = useTranslations("Shell");
  const titleId = useId();
  const [state, formAction, isPending] = useActionState(createFolder, undefined);

  useEffect(() => {
    if (state?.success) {
      onClose();
    }
  }, [state, onClose]);

  function handleSubmit(event: React.SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    const formData = new FormData(event.currentTarget);
    formData.set("description", "");

    startTransition(() => {
      formAction(formData);
    });
  }

  return (
    <Modal open title={t("newFolder")} closeLabel={t("close")} onClose={onClose}>
      <Form action={formAction} onSubmit={handleSubmit} className="flex flex-col gap-4">
        <TextField
          id={titleId}
          name="title"
          label={t("folderName")}
          placeholder={t("folderPlaceholder")}
          autoFocus
          required
        />
        {state?.error ? (
          <p className="flex items-center gap-2 text-sm text-rose">
            <CircleAlert className="h-4 w-4 shrink-0" />
            {state.error}
          </p>
        ) : null}
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={onClose}>
            {t("cancel")}
          </Button>
          <Button type="submit" disabled={isPending}>
            {t("create")}
          </Button>
        </div>
      </Form>
    </Modal>
  );
};

export default ModalNewFolder;
