import type { Document } from "@avazal/schema/documents";
import { Button } from "@avazal/ui/components/button";
import { CONNECTABLE } from "@/chat/provider-display";
import { DocumentSaveIndicator } from "@/documents/document-save-indicator";
import { useDocumentPublish } from "@/documents/use-document-publish";
import { startChatConnect } from "@/errors/show-error-toast";

const SYNCED = "Synced with Slack";

const whileChecking = (status: string, checking: boolean) =>
  checking && status === SYNCED ? "Checking Slack for changes…" : status;

function PublishDraftButton({
  sync,
}: {
  readonly sync: ReturnType<typeof useDocumentPublish>;
}) {
  return sync.publishable ? (
    <Button onClick={sync.publishDraft} size="compact-sm" variant="brand">
      Publish to Slack
    </Button>
  ) : null;
}

export function DocumentSyncStatus({
  checking = false,
  document,
  markdown,
  saved,
  localStatus,
}: {
  readonly checking?: boolean;
  readonly document: Document;
  readonly markdown: string;
  readonly saved: boolean;
  readonly localStatus: string;
}) {
  const sync = useDocumentPublish(document, markdown, saved);
  let status =
    document.draft === null && markdown === document.markdown
      ? SYNCED
      : "Not published to Slack";
  let retry: (() => void) | undefined;
  if (sync.pending) {
    status = "Syncing…";
  }
  if (sync.publish.isError) {
    status = "Saved · couldn't sync";
    retry = () => {
      if (sync.publish.variables) {
        sync.publish.mutate(sync.publish.variables);
      }
    };
  }
  if (sync.state === "failed") {
    status = "Saved · couldn't sync";
    retry = () => {
      if (document.draft) {
        sync.publish.mutate({
          id: document.node.id,
          expectedGeneration: document.draft.generation,
          bodyWrite: "replace-document",
          idempotencyKey: crypto.randomUUID(),
        });
      }
    };
  }
  if (sync.operation.isError || sync.refresh.isError) {
    status = "Saved · couldn't verify sync";
    retry = () => {
      if (sync.refresh.isError) {
        sync.refresh.mutate();
      } else {
        sync.operation.refetch();
      }
    };
  }
  if (sync.state === "unknown") {
    status = "Sync paused · waiting for Slack confirmation";
    retry = undefined;
  }
  if (
    sync.conflict ||
    (sync.state === "conflict" &&
      document.draft?.generation === sync.publish.variables?.expectedGeneration)
  ) {
    status = "Sync paused · edited in two places";
    retry = undefined;
  }
  if (!document.source?.canWrite) {
    status = saved ? "Saved · reconnect to sync" : localStatus;
    retry = () => startChatConnect(CONNECTABLE);
  }
  if (!saved) {
    status = localStatus;
  }
  if (sync.conflict) {
    return null;
  }
  return (
    <>
      <DocumentSaveIndicator
        status={whileChecking(status, checking)}
        synced={whileChecking(status, checking) === SYNCED}
      />
      <PublishDraftButton sync={sync} />
      {retry ? (
        <Button
          disabled={!saved || sync.pending}
          onClick={retry}
          size="compact-sm"
          variant="quiet"
        >
          {document.source?.canWrite ? "Retry sync" : "Reconnect Slack"}
        </Button>
      ) : null}
    </>
  );
}
