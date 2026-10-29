import type { Document } from "@avazal/schema/documents";
import { Button } from "@avazal/ui/components/button";
import { ArrowSquareOutIcon } from "@phosphor-icons/react";
import { useQuery } from "@tanstack/react-query";
import { useRef, useState } from "react";
import { CanvasOutline } from "@/documents/canvas-outline";
import { DocumentConflict } from "@/documents/document-conflict";
import { DocumentModeSwitch } from "@/documents/document-mode-switch";
import { DocumentSyncStatus } from "@/documents/document-sync-status";
import { type DocumentMode, DocumentView } from "@/documents/document-view";
import { documentQuery } from "@/documents/documents-queries";
import { useDocumentForm } from "@/documents/use-document-form";

const EDIT_MODES = ["edit", "markdown"] as const;
export function ConnectedCanvasDocument({
  initial,
}: {
  readonly initial: Document;
}) {
  const scrollRef = useRef<HTMLDivElement>(null);
  const query = useQuery({
    ...documentQuery(initial.node.id),
    initialData: initial,
  });
  const document = query.data;
  const session = useDocumentForm(document);
  const [mode, setMode] = useState<DocumentMode>("edit");
  let status = "Synced with Slack";
  if (session.markdown !== document.markdown) {
    status = "Draft saved";
  }
  if (session.dirty) {
    status = "Unsaved changes";
  }
  if (session.save.isPending) {
    status = "Saving…";
  }
  if (session.save.isError) {
    status = "Couldn't save";
  }
  if (query.isError) {
    return (
      <p className="p-10 text-ink-muted" role="alert">
        This canvas is unavailable. Reconnect Slack and try again.
      </p>
    );
  }
  return (
    <section
      aria-label={document.node.name}
      className="canvas-document relative flex min-h-0 min-w-0 flex-1 flex-col"
    >
      <CanvasOutline enabled={mode !== "markdown"} scrollRef={scrollRef} />
      <div
        className="min-h-0 flex-1 overflow-y-auto [scrollbar-gutter:stable]"
        data-canvas-scroll
        ref={scrollRef}
      >
        <div data-canvas-content>
          <div className="px-6 pt-4 pb-4">
            <header
              className="mx-auto flex w-170 max-w-full flex-wrap items-center gap-2"
              data-canvas-toolbar
            >
              <span
                className="min-w-0 flex-1 truncate text-ink-muted text-xs"
                title={document.node.name}
              >
                {document.node.name}
              </span>
              <DocumentSyncStatus
                document={document}
                localStatus={status}
                markdown={session.markdown}
                saved={
                  !(
                    session.dirty ||
                    session.save.isPending ||
                    session.save.isError
                  )
                }
              />
              {session.save.isError ? (
                <Button
                  onClick={() => session.save.mutate(session.markdown)}
                  size="compact-sm"
                  variant="soft"
                >
                  Retry save
                </Button>
              ) : null}
              <DocumentModeSwitch
                mode={mode}
                modes={EDIT_MODES}
                onMode={setMode}
              />
              <DocumentConflict
                document={document}
                markdown={session.markdown}
                onResolved={session.accept}
                saved={
                  !(
                    session.dirty ||
                    session.save.isPending ||
                    session.save.isError
                  )
                }
              />
              {document.source?.url ? (
                <a
                  aria-label="Open in Slack"
                  className="flex size-7 shrink-0 items-center justify-center rounded-sm text-ink-muted hover:bg-alpha-4 hover:text-ink focus-visible:outline-2 focus-visible:outline-ring"
                  href={document.source.url}
                  rel="noreferrer noopener"
                  target="_blank"
                  title="Open in Slack"
                >
                  <ArrowSquareOutIcon aria-hidden="true" className="size-4" />
                </a>
              ) : null}
            </header>
            {session.save.isError ? (
              <p
                className="mx-auto mt-2 w-170 max-w-full text-destructive text-xs"
                role="alert"
              >
                Your edits are still here. Retry saving.
              </p>
            ) : null}
          </div>
          <DocumentView
            key={session.editorKey}
            layout="canvas"
            markdown={session.markdown}
            mode={mode}
            onChange={session.change}
            title={document.node.name}
          />
        </div>
      </div>
    </section>
  );
}
