import type { Document } from "@avazal/schema/documents";
import { Button } from "@avazal/ui/components/button";
import { BaseDialog } from "@avazal/ui/components/dialog/base-dialog";
import { useForm, useStore } from "@tanstack/react-form";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { DocumentReader } from "@/documents/document-reader";
import {
  refreshDocument,
  resolveDocumentDraft,
} from "@/documents/document-sync-api";
import { documentQuery } from "@/documents/documents-queries";
import { MarkdownSourceEditor } from "@/documents/markdown-source-editor";
import { INLINE_ERRORS } from "@/errors/error-policy";

export function DocumentConflictDialog({
  document,
  markdown,
  onClose,
  onResolved,
}: {
  readonly document: Document;
  readonly markdown: string;
  readonly onClose: () => void;
  readonly onResolved: (document: Document) => void;
}) {
  const queryClient = useQueryClient();
  const current = useQuery({
    queryKey: ["documents", document.node.id, "review"],
    queryFn: ({ signal }) => refreshDocument(document.node.id, signal),
    staleTime: 0,
    meta: INLINE_ERRORS,
  });
  const form = useForm({ defaultValues: { markdown } });
  const draft = useStore(form.store, (state) => state.values.markdown);
  const resolve = useMutation({
    meta: INLINE_ERRORS,
    mutationFn: () => {
      const remote = current.data;
      if (
        remote?.node.revisionId === null ||
        remote?.node.revisionId === undefined ||
        remote.draft === null
      ) {
        throw new Error("Load the latest source before resolving.");
      }
      return resolveDocumentDraft({
        id: remote.node.id,
        baseRevisionId: remote.node.revisionId,
        expectedGeneration: remote.draft.generation,
        markdown: draft,
      });
    },
    onSuccess: (result) => {
      queryClient.setQueryData(documentQuery(result.node.id).queryKey, result);
      onResolved(result);
      onClose();
    },
  });
  return (
    <BaseDialog
      className="sm:max-w-5xl"
      description="Compare the latest source with your draft. Saving this resolution does not publish it."
      onClose={() => {
        if (!resolve.isPending) {
          onClose();
        }
      }}
      open
      title="Review source changes"
    >
      <div className="grid max-h-[60vh] min-h-60 grid-cols-2 gap-6 max-md:grid-cols-1">
        <section className="overflow-auto">
          <h2 className="mb-4 font-medium">Latest in Slack</h2>
          {current.isError || current.data === undefined ? (
            <p>
              {current.isError
                ? "Couldn't refresh Slack."
                : "Refreshing Slack…"}
            </p>
          ) : (
            <DocumentReader markdown={current.data.markdown} />
          )}
        </section>
        <section className="min-w-0 overflow-auto">
          <h2 className="mb-4 font-medium">Your draft</h2>
          <MarkdownSourceEditor
            onChange={(value) => form.setFieldValue("markdown", value)}
            value={draft}
          />
        </section>
      </div>
      {resolve.isError ? (
        <p className="text-destructive text-xs" role="alert">
          The source or draft changed again. Close and reopen this comparison;
          your saved draft is intact.
        </p>
      ) : null}
      <div className="flex justify-end gap-2">
        <Button
          disabled={resolve.isPending}
          onClick={onClose}
          size="sm"
          variant="quiet"
        >
          Cancel
        </Button>
        <Button
          disabled={
            current.data === undefined ||
            current.isError ||
            current.isFetching ||
            resolve.isPending
          }
          onClick={() => resolve.mutate()}
          size="sm"
        >
          {resolve.isPending ? "Saving…" : "Keep reviewed draft"}
        </Button>
      </div>
    </BaseDialog>
  );
}
