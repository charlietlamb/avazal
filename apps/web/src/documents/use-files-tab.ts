import type { DocumentId, FileNode } from "@avazal/schema/documents";
import { useLayoutEffect } from "react";
import { FILES_HOME_TAB } from "@/tabs/tab-model";
import { openInNewTab, rememberDocumentTab } from "@/tabs/tab-store";

export function useFilesTab(
  id: DocumentId | null,
  selected: FileNode | undefined
) {
  const home = id === null || selected?.kind === "folder";
  const file = selected?.kind === "file" ? selected : null;
  useLayoutEffect(() => {
    if (home) {
      openInNewTab(FILES_HOME_TAB);
    }
  }, [home]);
  const fileId = file?.id;
  const title = file?.name;
  useLayoutEffect(() => {
    if (fileId !== undefined && title !== undefined) {
      rememberDocumentTab({ id: fileId, kind: "document", title });
    }
  }, [fileId, title]);
  return home ? FILES_HOME_TAB.id : id;
}
