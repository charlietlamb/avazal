import type { DocumentId, FileNode } from "@avazal/schema/documents/documents";
import { FILES_HOME_TAB } from "@/tabs/tab-schema";
import { openInNewTab } from "@/tabs/tab-store";
import { useEnsureTab } from "@/tabs/use-ensure-tab";

export function useFilesTab(
  id: DocumentId | null,
  selected: FileNode | undefined
) {
  const home = id === null || selected?.kind === "folder";
  useEnsureTab(home ? FILES_HOME_TAB : null, openInNewTab);
  useEnsureTab(
    selected?.kind === "file"
      ? { id: selected.id, kind: "document", title: selected.name }
      : null
  );
  return home ? FILES_HOME_TAB.id : id;
}
