import type { Document, FileNode } from "@avazal/schema/documents";
import { Button } from "@avazal/ui/components/button";
import { useState } from "react";
import { DocumentConflict } from "@/documents/document-conflict";
import { DocumentHeader } from "@/documents/document-header";
import { DocumentSaveIndicator } from "@/documents/document-save-indicator";
import { DocumentSyncStatus } from "@/documents/document-sync-status";
import { type DocumentMode, DocumentView } from "@/documents/document-view";
import { fileAncestors } from "@/documents/file-tree";
import { SlackDocumentDirectory } from "@/documents/slack-document-directory";
import { useDocumentForm } from "@/documents/use-document-form";

export function NativeDocument({
  document,
  nodes,
  onProperties,
  onHistory,
}: {
  readonly document: Document;
  readonly nodes: readonly FileNode[];
  readonly onProperties: () => void;
  readonly onHistory: () => void;
}) {
  const [mode, setMode] = useState<DocumentMode>("edit");
  const state = useDocumentForm(document);
  let status =
    document.source !== null && document.draft !== null
      ? "Draft saved"
      : "Saved";
  if (state.dirty) {
    status = "Unsaved changes";
  }
  if (state.save.isPending) {
    status = "Saving…";
  }
  if (state.save.isError) {
    status = "Couldn't save";
  }
  return (
    <section
      aria-label={document.node.name}
      className="flex min-h-0 min-w-0 flex-1 flex-col"
    >
      <DocumentHeader
        markdown={state.markdown}
        mode={mode}
        onHistory={async () => {
          try {
            await state.save.mutateAsync(state.markdown);
            onHistory();
          } catch {
            return;
          }
        }}
        onMode={setMode}
        onProperties={onProperties}
        status={
          document.source === null ? (
            <DocumentSaveIndicator status={status} />
          ) : (
            <DocumentSyncStatus
              document={document}
              localStatus={status}
              markdown={state.markdown}
              saved={
                !(state.dirty || state.save.isPending || state.save.isError)
              }
            />
          )
        }
        trail={fileAncestors(nodes, document.node.id)}
      >
        <DocumentConflict
          document={document}
          markdown={state.markdown}
          onResolved={state.accept}
          saved={!(state.dirty || state.save.isPending || state.save.isError)}
        />
      </DocumentHeader>
      {state.save.isError || (state.incoming && state.dirty) ? (
        <div
          className="mx-5 flex items-center gap-3 rounded-control bg-chip px-3 py-2 text-xs"
          role="alert"
        >
          <span>
            Your edits are still here.{" "}
            {state.incoming
              ? "A newer version is available; copy your changes before reloading."
              : "Saving failed. Retry when you're connected."}
          </span>
          <Button
            onClick={() => state.save.mutate(state.markdown)}
            size="compact-sm"
            variant="soft"
          >
            Retry
          </Button>
        </div>
      ) : null}
      <SlackDocumentDirectory
        markdown={state.markdown}
        workspaceId={document.source?.workspaceId}
      >
        <DocumentView
          key={state.editorKey}
          markdown={state.markdown}
          mode={mode}
          onChange={state.change}
        />
      </SlackDocumentDirectory>
    </section>
  );
}
