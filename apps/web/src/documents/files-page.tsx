import type { DocumentId, FileNode } from "@avazal/schema/documents/documents";
import { Button } from "@avazal/ui/components/buttons/button";
import { EmptyState } from "@avazal/ui/components/feedback/empty-state";
import { FileTextIcon } from "@phosphor-icons/react";
import { useQuery } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { DocumentHistory } from "@/documents/document-history";
import { documentsQuery } from "@/documents/documents-queries";
import { preloadRichEditor } from "@/documents/editor-preload";
import { FilePropertiesDialog } from "@/documents/file-properties-dialog";
import { FilesScreen } from "@/documents/files-screen";
import { OpenDocument } from "@/documents/open-document";
import type { FileDialog } from "@/documents/use-file-properties";
import { useFilesTab } from "@/documents/use-files-tab";
import { useSessionUser } from "@/lib/auth-session-actions";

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
            <EmptyState.Icon>
              <FileTextIcon />
            </EmptyState.Icon>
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
      {dialog === null ? null : (
        <FilePropertiesDialog
          dialog={dialog}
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
      {history && id !== null ? (
        <DocumentHistory id={id} onClose={() => setHistory(false)} />
      ) : null}
    </>
  );
}
