import type { DocumentId, DocumentRevisionId } from "@avazal/schema/documents";
import { Button } from "@avazal/ui/components/button";
import { BaseDialog } from "@avazal/ui/components/dialog/base-dialog";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { DocumentRevisionPreview } from "@/documents/document-revision-preview";
import { documentHistoryQuery } from "@/documents/documents-queries";

export function DocumentHistory({
  id,
  onClose,
}: {
  readonly id: DocumentId;
  readonly onClose: () => void;
}) {
  const [selected, setSelected] = useState<DocumentRevisionId | null>(null);
  const history = useQuery(documentHistoryQuery(id));
  return (
    <BaseDialog
      className="sm:max-w-3xl"
      onClose={onClose}
      open
      title="Version history"
    >
      <div className="grid gap-5">
        {selected === null ? (
          <div className="max-h-80 overflow-y-auto">
            {history.isPending ? (
              <p className="text-ink-muted">Loading versions…</p>
            ) : null}
            {history.isError ? (
              <p role="alert">Couldn't load version history.</p>
            ) : null}
            <ol className="grid gap-3">
              {!history.isError &&
                history.data?.map((revision) => (
                  <li
                    className="flex items-center justify-between gap-3 border-border border-b py-2 text-xs"
                    key={revision.id}
                  >
                    <Button
                      onClick={() => setSelected(revision.id)}
                      size="sm"
                      variant="quiet"
                    >
                      {revision.origin === "remote"
                        ? "Source update"
                        : "Saved version"}
                    </Button>
                    <time
                      className="text-ink-muted"
                      dateTime={revision.createdAt}
                    >
                      {new Date(revision.createdAt).toLocaleString()}
                    </time>
                  </li>
                ))}
            </ol>
          </div>
        ) : (
          <>
            <Button onClick={() => setSelected(null)} size="sm" variant="quiet">
              Back to versions
            </Button>
            <DocumentRevisionPreview
              id={id}
              onRestored={onClose}
              revisionId={selected}
            />
          </>
        )}
      </div>
    </BaseDialog>
  );
}
