import type { ButtonHTMLAttributes, ReactNode } from "react";
import type { Id } from "@/root/convex/_generated/dataModel";
import { z } from "zod";

export interface ImageProps {
  width: number;
  height: number;
  alt?: string;
  src?: string;
  className?: string;
}
export interface LogoProps extends ImageProps {
  type: "default" | "white";
}

export interface IconProps {
  width: number;
  height: number;
  className?: string;
}

/** Native button props + optional `label` when you prefer a string prop over `children`. */
export type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  label?: ReactNode;
};

export interface SearchBarProps {
  placeholder: string;
}

const languages = ["english", "polish"] as const;

export type Language = (typeof languages)[number];

export const languageSchema = z.enum(languages);

export interface LanguageChooserProps {
  id: string;
  name: string;
  label?: string;
  defaultValue?: Language;
  className?: string;
}

export interface Flashcard {
  id: string;
  kind?: "language";
  term?: string;
  definition?: string;
  termExample?: string;
  definitionExample?: string;
  termLanguage?: Language;
  definitionLanguage?: Language;
  order?: number;
  imageUrl?: string;
  imageStorageId?: Id<"_storage">;
  imageAlt?: string;
  imageCredit?: string;
}

export interface FlashcardsFormProps {
  operation: "create" | "edit" | "delete";
  title?: string;
  description?: string;
  visibility?: "public" | "private";
  termLanguage?: Language;
  definitionLanguage?: Language;
  flashcards?: Array<Flashcard>;
}

export interface LibrarySetItem {
  id: Id<"courses">;
  key: number;
  title: string;
  termCount: number;
  author: string;
  href: string;
  creationTime: number;
}

export interface LibrarySetGroupData {
  label: string;
  items: Array<LibrarySetItem>;
}

export interface Taxonomy {
  authorId: Id<"users">;
  type: string;
  slug: string;
  title: string;
  description: string;
}

export type FolderColor = "mint" | "cyan" | "violet" | "amber" | "rose";

export interface Folder {
  id?: string;
  title: string;
  slug: string;
  parentId?: string | null;
  parentSlug?: string | null;
  color?: FolderColor | null;
}
