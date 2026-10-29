import type {
  DocumentBodyWrite,
  PublishDocument,
} from "@avazal/schema/document-sync";
import type {
  Document,
  DocumentOperationState,
} from "@avazal/schema/documents";
import { Button } from "@avazal/ui/components/button";
import { BaseDialog } from "@avazal/ui/components/dialog/base-dialog";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useEffectEvent, useState } from "react";
import { CONNECTABLE } from "@/chat/provider-display";
import {
  fetchDocumentOperation,
  publishDocument,
  refreshDocument,
} from "@/documents/document-sync-api";
import { documentQuery } from "@/documents/documents-queries";
import { INLINE_ERRORS } from "@/errors/error-policy";
import { startChatConnect } from "@/errors/show-error-toast";
import { MailRequestError } from "@/mail/mail-api";

const visibleOperationState = (
  state: DocumentOperationState | undefined,
  document: Document,
  generation: number | undefined
) =>
  state === "conflict" &&
  document.draft !== null &&
  document.draft.generation !== generation &&
  document.draft.baseRevisionId === document.node.revisionId
    ? undefined
    : state;

const operationMessage = (
  state: DocumentOperationState | undefined,
  changed: boolean,
  completedSteps: number
) => {
  if (state === "verified" && !changed) {
    return "Published";
  }
  if (state === "conflict") {
    return "Slack changed. Review your draft.";
  }
  if (state === "unknown" && completedSteps > 0) {
    return "Some changes reached Slack. Review the canvas before publishing again.";
  }
  if (state === "unknown" || state === "failed") {
    return "Publish needs review. Your draft is saved.";
  }
  return null;
};

const publishErrorMessage = (error: unknown) =>
  error instanceof MailRequestError && error.status === 409
    ? "This draft or an earlier publish needs review. Open Slack and compare the latest content before trying again."
    : "Publishing couldn't be confirmed. Retry the same request to check its result.";

const writeMode = (base: string, markdown: string): DocumentBodyWrite => {
  const prefix = `${base}\n\n`;
  return base.length > 0 &&
    markdown.startsWith(prefix) &&
    markdown.slice(prefix.length).trim().length > 0
    ? "append-only"
    : "replace-document";
};

export function DocumentPublish({
  document,
  markdown,
  flush,
}: {
  readonly document: Document;
  readonly markdown: string;
  readonly flush: () => Promise<Document>;
}) {
  const [confirm, setConfirm] = useState(false);
  const queryClient = useQueryClient();
  const publish = useMutation({
    mutationFn: publishDocument,
    meta: INLINE_ERRORS,
    onSuccess: () => setConfirm(false),
  });
  const prepare = useMutation({
    meta: INLINE_ERRORS,
    mutationFn: async (bodyWrite: DocumentBodyWrite) => {
      const saved = await flush();
      if (saved.draft === null) {
        throw new Error("Save a draft before publishing.");
      }
      const input: PublishDocument = {
        id: saved.node.id,
        expectedGeneration: saved.draft.generation,
        idempotencyKey: crypto.randomUUID(),
        bodyWrite,
      };
      return publish.mutateAsync(input);
    },
    onSuccess: () => setConfirm(false),
  });
  const operation = useQuery({
    queryKey: ["documents", document.node.id, "operation", publish.data?.id],
    enabled: publish.data !== undefined,
    queryFn: ({ signal }) => {
      if (publish.data === undefined) {
        throw new Error("No publish operation.");
      }
      return fetchDocumentOperation(document.node.id, publish.data.id, signal);
    },
    initialData: publish.data,
    refetchInterval: (query) =>
      query.state.data?.state === "queued" ||
      query.state.data?.state === "applying"
        ? 1000
        : false,
    meta: INLINE_ERRORS,
  });
  const refresh = useMutation({
    mutationFn: () => refreshDocument(document.node.id),
    meta: INLINE_ERRORS,
    onSuccess: (result) =>
      queryClient.setQueryData(documentQuery(result.node.id).queryKey, result),
  });
  const state = operation.data?.state;
  const readBack = useEffectEvent(() => refresh.mutate());
  useEffect(() => {
    if (state === "verified" || state === "conflict") {
      readBack();
    }
  }, [state]);
  const pending =
    prepare.isPending ||
    publish.isPending ||
    state === "queued" ||
    state === "applying";
  const changed = markdown !== document.markdown;
  const bodyWrite = writeMode(document.markdown, markdown);
  return (
    <>
      {document.source !== null && !document.source.canWrite ? (
        <Button
          onClick={async () => {
            try {
              await flush();
              startChatConnect(CONNECTABLE);
            } catch {
              return;
            }
          }}
          size="compact-sm"
          variant="quiet"
        >
          Reconnect Slack to publish
        </Button>
      ) : (
        <Button
          disabled={
            !(document.source?.canWrite && changed) ||
            pending ||
            state === "unknown"
          }
          onClick={() => setConfirm(true)}
          size="compact-sm"
          variant="quiet"
        >
          {pending ? "Publishing…" : "Publish changes ↗"}
        </Button>
      )}
      <span className="text-ink-subtle text-xs" role="status">
        {operationMessage(
          visibleOperationState(
            state,
            document,
            publish.variables?.expectedGeneration
          ),
          changed,
          operation.data?.nextStep ?? 0
        )}
      </span>
      {confirm ? (
        <BaseDialog
          onClose={() => {
            if (!pending) {
              setConfirm(false);
            }
          }}
          open
          title={
            bodyWrite === "append-only"
              ? "Publish new content to Slack?"
              : "Replace this canvas in Slack?"
          }
        >
          <p className="text-ink-muted text-sm">
            {bodyWrite === "append-only"
              ? "The new content will be added to the connected canvas."
              : "This replaces the canvas body with your draft. Slack does not provide an atomic revision check, so simultaneous edits in Slack could be overwritten."}
          </p>
          {publish.isError || prepare.isError ? (
            <p className="text-destructive text-xs" role="alert">
              {publishErrorMessage(publish.error)}
            </p>
          ) : null}
          <div className="flex justify-end gap-2">
            <Button
              disabled={pending}
              onClick={() => setConfirm(false)}
              size="sm"
              variant="quiet"
            >
              Cancel
            </Button>
            <Button
              disabled={pending}
              onClick={() => {
                if (publish.isError && publish.variables !== undefined) {
                  publish.mutate(publish.variables);
                } else {
                  prepare.mutate(bodyWrite);
                }
              }}
              size="sm"
            >
              {pending ? "Publishing…" : "Publish"}
            </Button>
          </div>
        </BaseDialog>
      ) : null}
    </>
  );
}
