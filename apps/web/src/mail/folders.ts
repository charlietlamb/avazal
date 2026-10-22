import type { Folder } from "@avazal/schema/mail-ai";

interface FolderMeta {
  readonly empty: string;
  readonly label: string;
}

export const FOLDERS: Record<Folder, FolderMeta> = {
  drafts: { label: "Drafts", empty: "No drafts" },
  rescue: {
    label: "Possibly not spam",
    empty: "Nothing from your contacts in spam",
  },
};

export const FOLDER_ORDER: readonly Folder[] = ["drafts", "rescue"];
