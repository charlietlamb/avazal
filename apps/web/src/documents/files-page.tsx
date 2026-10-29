import type { DocumentId, FileNode } from "@avazal/schema/documents";
import { Button } from "@avazal/ui/components/button";
import { EmptyState } from "@avazal/ui/components/empty-state";
import { FileTextIcon } from "@phosphor-icons/react";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { DocumentHistory } from "@/documents/document-history";
import { documentQuery, documentsQuery } from "@/documents/documents-queries";
import {
  type FileDialog,
  FilePropertiesDialog,
} from "@/documents/file-properties-dialog";
import { FilesScreen } from "@/documents/files-screen";
import { NativeDocument } from "@/documents/native-document";
import { useSessionUser } from "@/lib/auth-client";
import { openInNewTab } from "@/tabs/tab-store";

function OpenDocument({
  id,
  nodes,
  onProperties,
  onHistory,
}: {
  readonly id: DocumentId;
  readonly nodes: readonly FileNode[];
  readonly onProperties: (node: FileNode) => void;
  readonly onHistory: () => void;
}) {
  const document = useQuery(documentQuery(id));
  if (document.isError || document.data === undefined) {
    return (
      <div className="p-10 text-ink-muted" role="status">
        {document.isError
          ? "This document isn't available."
          : "Loading document…"}
      </div>
    );
  }
  return (
    <NativeDocument
      document={document.data}
      key={id}
      nodes={nodes}
      onHistory={onHistory}
      onProperties={() => onProperties(document.data.node)}
    />
  );
}

export function FilesPage({
  id,
  onSelect,
}: {
  readonly id: DocumentId | null;
  readonly onSelect: (id: DocumentId | null) => void;
}) {
  const nodes = useQuery(documentsQuery());
  const user = useSessionUser();
  const [dialog, setDialog] = useState<FileDialog | null>(null);
  const [history, setHistory] = useState(false);
  const selected = nodes.data?.find((node) => node.id === id);
  const select = (node: FileNode) => {
    if (node.kind === "file") {
      openInNewTab({ id: node.id, kind: "document", title: node.name });
    }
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
        nodes={nodes.data ?? []}
        onCreate={create}
        onEmpty={() => onSelect(null)}
        onSelect={select}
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
