import type {
  DocumentId,
  DocumentRevisionId,
} from "@avazal/schema/documents/documents";
import { DialogFooter } from "@avazal/ui/components/dialog-frame/dialog-footer";
import { DialogFrame } from "@avazal/ui/components/dialog-frame/dialog-frame";
import { SkeletonScope } from "@avazal/ui/components/ui/skeleton-scope";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { DocumentWriteBlocked } from "@/documents/api/document-write-blocked";
import {
  fetchDocumentRevision,
  restoreDocument,
} from "@/documents/api/documents-api";
import { documentKeys, documentQuery } from "@/documents/api/documents-queries";
import { DocumentReader } from "@/documents/document/document-reader";
import { INLINE_ERRORS } from "@/errors/error-policy";

const PLACEHOLDER_MARKDOWN = [
  "# Version title",
  "A first paragraph of the saved version, long enough to wrap across the reader.",
  "## A section heading",
  "- A list item with a few words",
  "- Another list item",
  "A closing paragraph that runs most of the way across the line.",
].join("\n\n");

export function DocumentRevisionPreview({
  id,
  onBack,
  onRestored,
  revisionId,
}: {
  readonly id: DocumentId;
  readonly onBack: () => void;
  readonly onRestored: () => void;
  readonly revisionId: DocumentRevisionId;
}) {
  const client = useQueryClient();
  const current = useQuery(documentQuery(id));
  const revision = useQuery({
    queryKey: documentKeys.revision(id, revisionId),
    queryFn: ({ signal }) => fetchDocumentRevision(id, revisionId, signal),
    meta: INLINE_ERRORS,
  });
  const restore = useMutation({
    scope: { id: `document:${id}` },
    meta: INLINE_ERRORS,
    mutationFn: () => {
      const document = current.data;
      if (
        document?.node.revisionId === undefined ||
        document.node.revisionId === null
      ) {
        throw new DocumentWriteBlocked("CurrentRevisionNotLoaded");
      }
      return restoreDocument({
        id,
        revisionId,
        expectedRevisionId: document.node.revisionId,
        expectedGeneration: document.draft?.generation ?? 0,
      });
    },
    onSuccess: (document) => {
      client.setQueryData(documentQuery(id).queryKey, document);
      client.invalidateQueries({ queryKey: documentKeys.all });
      onRestored();
    },
  });
  if (revision.isError || current.isError) {
    return (
      <DialogFrame.Failure
        reason="Close and try again."
        title="Couldn't load this version"
      />
    );
  }
  const loading = revision.data === undefined || current.data === undefined;
  return (
    <>
      <SkeletonScope loading={loading}>
        <section className="grid min-w-0 gap-4">
          <div className="h-[45vh] overflow-auto rounded-control border border-border p-5">
            <DocumentReader
              markdown={revision.data?.markdown ?? PLACEHOLDER_MARKDOWN}
            />
          </div>
          <p className="text-ink-muted text-xs">
            {(current.data?.source ?? null) === null
              ? "Restore this text as a new saved version. Previous versions remain available."
              : "Restore this text as a local draft. This replaces your saved draft and does not publish to Slack."}
          </p>
        </section>
      </SkeletonScope>
      {restore.isError ? (
        <DialogFrame.Failure
          reason="The document may have changed; close and reopen history before trying again."
          title="Couldn't restore"
        />
      ) : null}
      <DialogFooter
        cancelLabel="Back to versions"
        disabled={loading || current.isFetching}
        label="Restore this version"
        onCancel={onBack}
        onConfirm={() => restore.mutate()}
        pending={restore.isPending}
        pendingLabel="Restoring…"
      />
    </>
  );
}
