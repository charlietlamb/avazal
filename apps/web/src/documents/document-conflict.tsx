import type { Document } from "@avazal/schema/documents";
import { Button } from "@avazal/ui/components/button";
import { lazy, Suspense, useState } from "react";

const DocumentConflictDialog = lazy(() =>
  import("@/documents/document-conflict-dialog").then((module) => ({
    default: module.DocumentConflictDialog,
  }))
);
export function DocumentConflict({
  document,
  markdown,
  onResolved,
}: {
  readonly document: Document;
  readonly markdown: string;
  readonly onResolved: (document: Document) => void;
}) {
  const [open, setOpen] = useState(false);
  if (
    document.source === null ||
    document.draft === null ||
    document.draft.baseRevisionId === document.node.revisionId
  ) {
    return null;
  }
  return (
    <>
      <Button onClick={() => setOpen(true)} size="compact-sm" variant="soft">
        Review changes
      </Button>
      {open ? (
        <Suspense fallback={<span role="status">Opening comparison…</span>}>
          <DocumentConflictDialog
            document={document}
            markdown={markdown}
            onClose={() => setOpen(false)}
            onResolved={onResolved}
          />
        </Suspense>
      ) : null}
    </>
  );
}
