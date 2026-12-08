import type { OperationReceipt } from "@avazal/schema/chat/operations/operation-result";
import { Button } from "@avazal/ui/components/buttons/button";
import { DialogFrame } from "@avazal/ui/components/dialog-frame/dialog-frame";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import {
  fetchOperationReceipt,
  operationReceiptId,
} from "@/chat/api/operation-request";
import { failureReason } from "@/chat/composer/sending/send-failure";
import { chatKeys } from "@/chat/data/chat-keys";
import {
  useChatDirectory,
  useServiceLabel,
} from "@/components/chat/shell/chat-context";

const statusMessage = (outcome: OperationReceipt["outcome"] | undefined) => {
  if (outcome?._tag === "Pending" || outcome?._tag === "Unresolved") {
    return "Still awaiting confirmation. This change will not be sent again.";
  }
  return outcome?._tag === "Rejected" ? outcome.reason : null;
};
export function OperationFailure({
  error,
  title,
  onConfirmed,
  onRejected,
}: {
  readonly error: unknown;
  readonly title: string;
  readonly onConfirmed: () => void;
  readonly onRejected?: () => void;
}) {
  const { workspaceId } = useChatDirectory();
  const service = useServiceLabel() ?? "Slack";
  const id = operationReceiptId(error);
  const client = useQueryClient();
  const check = useMutation({
    mutationFn: ({
      workspace,
      receipt,
    }: {
      workspace: NonNullable<typeof workspaceId>;
      receipt: NonNullable<typeof id>;
    }) => fetchOperationReceipt(workspace, receipt),
    retry: false,
    onSuccess: async (receipt, { workspace }) => {
      if (receipt.outcome._tag === "Rejected") {
        onRejected?.();
      }
      if (receipt.outcome._tag === "Succeeded") {
        await client.invalidateQueries({
          queryKey: chatKeys.workspace(workspace),
        });
        onConfirmed();
      }
    },
  });
  const message = statusMessage(check.data?.outcome);
  return (
    <div className="flex flex-col gap-2">
      <DialogFrame.Failure
        reason={message ?? failureReason(error, service)}
        title={title}
      />
      {id && workspaceId ? (
        <Button
          disabled={check.isPending}
          onClick={() => check.mutate({ workspace: workspaceId, receipt: id })}
          size="mail"
          type="button"
          variant="line"
        >
          {check.isPending ? "Checking…" : "Check status"}
        </Button>
      ) : null}
      {check.isError ? (
        <p className="text-ink-subtle text-xs">
          Could not retrieve the receipt. Check {service} before making another
          change.
        </p>
      ) : null}
    </div>
  );
}
