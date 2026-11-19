import type { Document, FileNode } from "@avazal/schema/documents/documents";
import { Button } from "@avazal/ui/components/buttons/button";
import { useState } from "react";
import { CanvasSyncStatus } from "@/documents/canvas/canvas-sync-status";
import { useCanvasLive } from "@/documents/canvas/live/use-canvas-live";
import { DocumentConflict } from "@/documents/document/document-conflict";
import type { DocumentMode } from "@/documents/document/document-editors";
import { DocumentHeader } from "@/documents/document/document-header";
import { DocumentRelatedTodos } from "@/documents/document/document-related-todos";
import { DocumentSaveIndicator } from "@/documents/document/document-save-indicator";
import { useDocumentForm } from "@/documents/document/use-document-form";
import { FileDocumentView } from "@/documents/files/file-document-view";
import { fileTrail } from "@/documents/files/file-tree";
import { SlackDocumentDirectory } from "@/documents/slack/slack-document-directory";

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
  const live = useCanvasLive(document, state);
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
            <CanvasSyncStatus state={live.state} />
          )
        }
        trail={fileTrail(nodes, document.node.id)}
      >
        <DocumentConflict
          document={document}
          markdown={state.markdown}
          onResolved={state.accept}
          paused={live.paused}
          saved={live.saved}
        />
      </DocumentHeader>
      <DocumentRelatedTodos id={document.node.id} />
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
        <FileDocumentView
          key={state.editorKey}
          markdown={state.markdown}
          mode={mode}
          onChange={state.change}
        />
      </SlackDocumentDirectory>
    </section>
  );
}
