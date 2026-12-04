import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/controls/button";
import { DetailRow } from "@/components/detail-row/detail-row";
import { rotateSecretMutation, sourceKeys } from "@/queries/source-queries";

export function WebhookSecret({
  sourceId,
  secretHint,
}: {
  readonly sourceId: string;
  readonly secretHint: string;
}) {
  const queryClient = useQueryClient();
  const rotate = useMutation({
    ...rotateSecretMutation(),
    onSuccess: (source) => {
      queryClient.setQueryData(sourceKeys.detail(sourceId), source);
    },
  });
  return (
    <DetailRow className="h-9" label="Signing secret" labelClassName="w-28">
      <div className="font-mono text-ink text-xs/4">
        whsec_{"•".repeat(12)}
        {secretHint}
      </div>
      <Button
        className="ml-2 rounded-md"
        disabled={rotate.isPending}
        onClick={() => rotate.mutate(sourceId)}
        variant="ghost"
      >
        Rotate
      </Button>
    </DetailRow>
  );
}
