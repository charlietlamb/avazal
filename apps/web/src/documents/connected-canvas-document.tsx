import type { Document } from "@avazal/schema/documents";
import { Button } from "@avazal/ui/components/button";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { DocumentConflict } from "@/documents/document-conflict";
import { DocumentModeSwitch } from "@/documents/document-mode-switch";
import { DocumentPublish } from "@/documents/document-publish";
import { type DocumentMode, DocumentView } from "@/documents/document-view";
import { documentQuery } from "@/documents/documents-queries";
import { useDocumentForm } from "@/documents/use-document-form";

const READ_MODES = ["read", "markdown"] as const;
const EDIT_MODES = ["edit", "markdown"] as const;
export function ConnectedCanvasDocument({
  initial,
}: {
  readonly initial: Document;
}) {
  const query = useQuery({
    ...documentQuery(initial.node.id),
    initialData: initial,
  });
  const document = query.data;
  const session = useDocumentForm(document);
  const [mode, setMode] = useState<DocumentMode>("read");
  const editing = mode !== "read";
  let status = "Synced with Slack";
  if (document.draft !== null || session.dirty) {
    status = "Local draft · not published";
  }
  if (session.save.isPending) {
    status = "Saving draft…";
  }
  if (session.save.isError) {
    status = "Couldn't save draft";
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
      className="flex min-h-0 min-w-0 flex-1 flex-col"
    >
      <div className="flex shrink-0 justify-center px-6 pt-10">
        <div className="w-170 min-w-0 max-w-full">
          <header className="flex flex-wrap items-center gap-3">
            <h1 className="min-w-0 flex-1 font-semibold text-2xl text-ink tracking-heading">
              {document.node.name}
            </h1>
            <DocumentModeSwitch
              mode={mode}
              modes={editing ? EDIT_MODES : READ_MODES}
              onMode={setMode}
            />
            {editing ? (
              <DocumentPublish
                document={document}
                flush={() => session.save.mutateAsync(session.markdown)}
                markdown={session.markdown}
              />
            ) : (
              <Button
                onClick={() => setMode("edit")}
                size="compact-sm"
                variant="quiet"
              >
                Edit
              </Button>
            )}
            {document.source?.url === null ||
            document.source === null ? null : (
              <a
                className="text-ink-muted text-xs hover:text-ink"
                href={document.source.url}
                rel="noreferrer noopener"
                target="_blank"
              >
                Open in Slack ↗
              </a>
            )}
            <DocumentConflict
              document={document}
              markdown={session.markdown}
              onResolved={session.accept}
            />
          </header>
          <p aria-live="polite" className="mt-3 text-ink-subtle text-xs">
            {status}
          </p>
          {session.save.isError || (session.incoming && session.dirty) ? (
            <p className="mt-3 text-destructive text-xs" role="alert">
              Your edits are preserved. The source may have changed; review
              before publishing.
            </p>
          ) : null}
        </div>
      </div>
      <DocumentView
        key={session.editorKey}
        layout="canvas"
        markdown={session.markdown}
        mode={mode}
        onChange={session.change}
        title={document.node.name}
      />
    </section>
  );
}
