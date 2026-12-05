import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Button } from "@/ledger/components/controls/button";
import { DetailRow } from "@/ledger/components/detail-row/detail-row";
import { MonoText } from "@/ledger/components/mono-text/mono-text";
import { revealSecret } from "@/ledger/features/sources/revealed-secret";
import {
  rotateSecretMutation,
  sourceKeys,
} from "@/ledger/queries/source-queries";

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
    onSuccess: ({ secret, ...source }) => {
      queryClient.setQueryData(sourceKeys.detail(sourceId), source);
      revealSecret(queryClient, { id: sourceId, secret });
    },
  });
  return (
    <DetailRow className="h-9" label="Signing secret" labelClassName="w-28">
      <MonoText>
        whsec_{"•".repeat(12)}
        {secretHint}
      </MonoText>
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
