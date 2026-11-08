import type { DocumentId, FileNode } from "@avazal/schema/documents/documents";
import { useQuery } from "@tanstack/react-query";
import { documentQuery } from "@/documents/api/documents-queries";
import { DocumentLoading } from "@/documents/document/document-loading";
import { NativeDocument } from "@/documents/document/native-document";
import { fileAncestors } from "@/documents/files/file-tree";

export function OpenDocument({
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
  if (document.isPending) {
    return <DocumentLoading trail={fileAncestors(nodes, id)} />;
  }
  if (document.data === undefined) {
    return (
      <div className="p-10 text-ink-muted" role="status">
        This document isn't available.
      </div>
    );
  }
  return (
    <>
      {document.isError ? (
        <p className="p-10 text-ink-muted" role="alert">
          This document isn't available. Your unsaved edits are retained while
          access is checked.
        </p>
      ) : null}
      <div className="contents" hidden={document.isError}>
        <NativeDocument
          document={document.data}
          key={id}
          nodes={nodes}
          onHistory={onHistory}
          onProperties={() => onProperties(document.data.node)}
        />
      </div>
    </>
  );
}
