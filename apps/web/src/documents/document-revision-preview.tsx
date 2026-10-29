import type { DocumentId, DocumentRevisionId } from "@avazal/schema/documents";
import { Button } from "@avazal/ui/components/button";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { DocumentReader } from "@/documents/document-reader";
import {
  fetchDocumentRevision,
  restoreDocument,
} from "@/documents/documents-api";
import { DOCUMENTS_KEY, documentQuery } from "@/documents/documents-queries";
import { INLINE_ERRORS } from "@/errors/error-policy";

export function DocumentRevisionPreview({
  id,
  revisionId,
  onRestored,
}: {
  readonly id: DocumentId;
  readonly revisionId: DocumentRevisionId;
  readonly onRestored: () => void;
}) {
  const client = useQueryClient();
  const current = useQuery(documentQuery(id));
  const revision = useQuery({
    queryKey: [...DOCUMENTS_KEY, id, "revision", revisionId],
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
        throw new Error("Load the current document before restoring.");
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
      client.invalidateQueries({ queryKey: DOCUMENTS_KEY });
      onRestored();
    },
  });
  if (revision.isError || current.isError) {
    return <p role="alert">Couldn't load this version. Close and try again.</p>;
  }
  if (revision.data === undefined || current.data === undefined) {
    return <p role="status">Loading version…</p>;
  }
  return (
    <section className="grid min-w-0 gap-4">
      <div className="max-h-[45vh] overflow-auto rounded-control border border-border p-5">
        <DocumentReader markdown={revision.data.markdown} />
      </div>
      <p className="text-ink-muted text-xs">
        {current.data.source === null
          ? "Restore this text as a new saved version. Previous versions remain available."
          : "Restore this text as a local draft. This replaces your saved draft and does not publish to Slack."}
      </p>
      {restore.isError ? (
        <p className="text-xs" role="alert">
          Couldn't restore. The document may have changed; close and reopen
          history before trying again.
        </p>
      ) : null}
      <Button
        disabled={restore.isPending || current.isFetching}
        onClick={() => restore.mutate()}
        size="sm"
      >
        {restore.isPending ? "Restoring…" : "Restore this version"}
      </Button>
    </section>
  );
}
