import type { DocumentId, FileNode } from "@avazal/schema/documents/documents";
import { Button } from "@avazal/ui/components/buttons/button";
import { EmptyState } from "@avazal/ui/components/feedback/empty-state";
import { DialogPresence } from "@avazal/ui/components/ui/dialog/dialog-presence";
import { FileTextIcon } from "@phosphor-icons/react";
import { useQuery } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { documentsQuery } from "@/documents/api/documents-queries";
import { DocumentHistory } from "@/documents/document/history/document-history";
import { OpenDocument } from "@/documents/document/open-document";
import { preloadRichEditor } from "@/documents/editor/editor-preload";
import { FilePropertiesDialog } from "@/documents/files/file-properties-dialog";
import { FilesScreen } from "@/documents/files/files-screen";
import type { FileDialog } from "@/documents/files/use-file-properties";
import { useFilesTab } from "@/documents/files/use-files-tab";
import { useSessionUser } from "@/lib/auth/auth-session-actions";

export function FilesPage({
  id,
  onSelect,
}: {
  readonly id: DocumentId | null;
  readonly onSelect: (id: DocumentId | null) => void;
}) {
  const nodes = useQuery(documentsQuery());
  const user = useSessionUser();
  useEffect(preloadRichEditor, []);
  const [dialog, setDialog] = useState<FileDialog | null>(null);
  const [history, setHistory] = useState(false);
  const selected = nodes.data?.find((node) => node.id === id);
  const tab = useFilesTab(id, selected);
  const select = (node: FileNode) => {
    onSelect(node.id);
  };
  const create = (kind: "file" | "folder") =>
    setDialog({
      kind: "create",
      type: kind,
      parentId:
        selected?.kind === "folder"
          ? selected.id
          : (selected?.parentId ?? null),
    });
  return (
    <>
      <FilesScreen
        active={id}
        loading={nodes.isPending}
        nodes={nodes.data ?? []}
        onCreate={create}
        onSelect={select}
        tab={tab}
        user={user}
      >
        {id === null || selected?.kind === "folder" ? (
          <EmptyState variant="surface">
            <EmptyState.Art>
              <FileTextIcon weight="bold" />
            </EmptyState.Art>
            <EmptyState.Title>
              {selected?.name ?? "Your workspace documents"}
            </EmptyState.Title>
            <EmptyState.Description>
              {nodes.isError
                ? "Couldn't load your files. Try again."
                : "Keep team documents together, ready to read and edit."}
            </EmptyState.Description>
            <EmptyState.Actions>
              <Button onClick={() => create("file")} size="sm" variant="soft">
                New document
              </Button>
              {selected?.kind === "folder" ? (
                <Button
                  onClick={() =>
                    setDialog({ kind: "properties", node: selected })
                  }
                  size="sm"
                  variant="quiet"
                >
                  Folder properties
                </Button>
              ) : null}
            </EmptyState.Actions>
          </EmptyState>
        ) : (
          <OpenDocument
            id={id}
            nodes={nodes.data ?? []}
            onHistory={() => setHistory(true)}
            onProperties={(node) => setDialog({ kind: "properties", node })}
          />
        )}
      </FilesScreen>
      <DialogPresence value={dialog}>
        {(shown) => (
          <FilePropertiesDialog
            dialog={shown}
            nodes={nodes.data ?? []}
            onClose={() => setDialog(null)}
            onSaved={(node) => {
              if (node === null) {
                onSelect(null);
              } else {
                select(node);
              }
            }}
          />
        )}
      </DialogPresence>
      <DialogPresence value={history ? id : null}>
        {(shown) => (
          <DocumentHistory id={shown} onClose={() => setHistory(false)} />
        )}
      </DialogPresence>
    </>
  );
}
