import type { Folder } from "@avazal/schema/mail/ai";

interface FolderMeta {
  readonly empty: string;
  readonly label: string;
}

export const FOLDERS: Record<Folder, FolderMeta> = {
  drafts: { label: "Drafts", empty: "No drafts" },
  sent: { label: "Sent", empty: "Nothing sent yet" },
};

export const FOLDER_ORDER: readonly Folder[] = ["drafts", "sent"];
