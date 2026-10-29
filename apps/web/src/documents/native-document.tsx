import type { Document, FileNode } from "@avazal/schema/documents";
import { Button } from "@avazal/ui/components/button";
import {
  ClockCounterClockwiseIcon,
  DotsThreeIcon,
} from "@phosphor-icons/react";
import { useState } from "react";
import { DocumentConflict } from "@/documents/document-conflict";
import { DocumentModeSwitch } from "@/documents/document-mode-switch";
import { DocumentSaveIndicator } from "@/documents/document-save-indicator";
import { DocumentSyncStatus } from "@/documents/document-sync-status";
import { type DocumentMode, DocumentView } from "@/documents/document-view";
import { fileAncestors } from "@/documents/file-tree";
import { useDocumentForm } from "@/documents/use-document-form";

const MODES = ["read", "edit", "markdown"] as const;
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
      <header className="flex h-11 shrink-0 items-center gap-2 pr-3 pl-5">
        <nav
          aria-label="Breadcrumb"
          className="flex min-w-0 items-center gap-2 text-xs"
        >
          <span className="text-ink-subtle">Files</span>
          {fileAncestors(nodes, document.node.id).map((node) => (
            <span className="flex min-w-0 items-center gap-2" key={node.id}>
              <span aria-hidden className="text-ink-ghost">
                /
              </span>
              <span className="truncate text-ink">{node.name}</span>
            </span>
          ))}
        </nav>
        <span className="flex-1" />
        {document.source === null ? (
          <DocumentSaveIndicator status={status} />
        ) : (
          <DocumentSyncStatus
            document={document}
            localStatus={status}
            markdown={state.markdown}
            saved={!(state.dirty || state.save.isPending || state.save.isError)}
          />
        )}
        <DocumentModeSwitch mode={mode} modes={MODES} onMode={setMode} />
        <Button
          aria-label="Version history"
          disabled={state.save.isPending}
          onClick={async () => {
            try {
              await state.save.mutateAsync(state.markdown);
              onHistory();
            } catch {
              return;
            }
          }}
          size="icon-xs"
          variant="quiet"
        >
          <ClockCounterClockwiseIcon />
        </Button>
        <Button
          aria-label="Document properties"
          onClick={onProperties}
          size="icon-xs"
          variant="quiet"
        >
          <DotsThreeIcon />
        </Button>
        <DocumentConflict
          document={document}
          markdown={state.markdown}
          onResolved={state.accept}
          saved={!(state.dirty || state.save.isPending || state.save.isError)}
        />
      </header>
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
      <DocumentView
        key={state.editorKey}
        markdown={state.markdown}
        mode={mode}
        onChange={state.change}
      />
    </section>
  );
}
