import type { Folder } from "@avazal/schema/mail-ai";
import { FOLDERS } from "@/mail/folders";

export function FolderViewHeader({ folder }: { readonly folder: Folder }) {
  return (
    <h2 className="pl-2.5 font-medium text-[13px] text-ink leading-4">
      {FOLDERS[folder].label}
    </h2>
  );
}
