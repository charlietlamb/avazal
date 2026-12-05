import { ConfirmDialog } from "@avazal/ui/components/dialog/confirm-dialog";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import type { Source } from "@/ledger/api/contract/source";
import { ledger } from "@/ledger/api/ledger";
import { Button } from "@/ledger/components/controls/button";
import { sourceKeys } from "@/ledger/queries/source-queries";

export function DisableGitHubWebhook({ source }: { readonly source: Source }) {
  const queryClient = useQueryClient();
  const [confirming, setConfirming] = useState(false);
  const disable = useMutation({
    mutationFn: () =>
      ledger("sources.update", { id: source.id, enabled: false }),
    onSuccess: () =>
      queryClient.invalidateQueries({ queryKey: sourceKeys.all }),
  });
  return (
    <>
      <Button onClick={() => setConfirming(true)} variant="outline">
        Disable webhook
      </Button>
      {confirming ? (
        <ConfirmDialog
          confirmLabel="Disable webhook"
          description={`Avazal will stop receiving events from ${source.name} through this manual webhook. Past events won’t be deleted.`}
          onClose={() => setConfirming(false)}
          onConfirm={async () => {
            await disable.mutateAsync();
          }}
          open
          title="Disable manual GitHub webhook?"
          tone="destructive"
        />
      ) : null}
    </>
  );
}
