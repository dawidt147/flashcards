"use client";

import Form from "next/form";
import { useActionState, useEffect, useId, useState, startTransition } from "react";
import { useTranslations } from "next-intl";
import { CircleAlert } from "lucide-react";
import { createFolder } from "@/lib/actions/taxonomies";
import { Button } from "@/components/ui/button";
import { Modal } from "@/components/ui/modal";
import { TextField } from "@/components/ui/text-field";
import { flattenFolderTree } from "@/lib/folders/tree";
import { cn } from "@/lib/ui/cn";
import type { Folder, FolderColor } from "@/types/interfaces";

const FOLDER_COLORS: Array<{ id: FolderColor; bg: string; label: string }> = [
  { id: "mint", bg: "bg-mint", label: "Mint" },
  { id: "cyan", bg: "bg-cyan", label: "Cyan" },
  { id: "violet", bg: "bg-violet", label: "Violet" },
  { id: "amber", bg: "bg-amber", label: "Amber" },
  { id: "rose", bg: "bg-rose", label: "Rose" },
];

type ModalNewFolderProps = {
  folders: Folder[];
  defaultParentSlug?: string | null;
  onClose: () => void;
};

const ModalNewFolder = ({
  folders,
  defaultParentSlug = null,
  onClose,
}: ModalNewFolderProps) => {
  const t = useTranslations("Shell");
  const titleId = useId();
  const parentId = useId();
  const [parentSlug, setParentSlug] = useState(defaultParentSlug ?? "");
  const [color, setColor] = useState<FolderColor>("violet");
  const [state, formAction, isPending] = useActionState(createFolder, undefined);
  const flatFolders = flattenFolderTree(folders).filter((item) => item.depth < 4);

  useEffect(() => {
    if (state?.success) {
      onClose();
    }
  }, [state, onClose]);

  function handleSubmit(event: React.SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    const formData = new FormData(event.currentTarget);
    formData.set("description", "");
    formData.set("parentSlug", parentSlug);
    formData.set("color", color);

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
        {flatFolders.length > 0 ? (
          <label htmlFor={parentId} className="flex flex-col gap-1.5">
            <span className="text-sm font-medium">{t("parentFolder")}</span>
            <select
              id={parentId}
              name="parentSlug"
              value={parentSlug}
              onChange={(event) => setParentSlug(event.target.value)}
              className="bg-bg"
            >
              <option value="">{t("noParentFolder")}</option>
              {flatFolders.map((item) => (
                <option key={item.folder.slug} value={item.folder.slug}>
                  {item.pathLabel}
                </option>
              ))}
            </select>
          </label>
        ) : null}
        <div>
          <span className="text-sm font-medium">Color</span>
          <div className="mt-2 flex gap-2.5" role="radiogroup" aria-label="Folder color">
            {FOLDER_COLORS.map((swatch) => {
              const selected = color === swatch.id;
              return (
                <button
                  key={swatch.id}
                  type="button"
                  role="radio"
                  aria-checked={selected}
                  aria-label={swatch.label}
                  onClick={() => setColor(swatch.id)}
                  className={cn(
                    "h-8 w-8 rounded-lg transition-transform",
                    swatch.bg,
                    selected
                      ? "ring-2 ring-ink ring-offset-2 ring-offset-[rgb(var(--surface))]"
                      : "opacity-80 hover:opacity-100",
                  )}
                />
              );
            })}
          </div>
        </div>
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
