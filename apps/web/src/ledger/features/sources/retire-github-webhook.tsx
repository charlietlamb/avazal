import { ConfirmDialog } from "@avazal/ui/components/dialog/confirm-dialog";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import type { Source } from "@/ledger/api/contract/source";
import { ledger, showsSampleData } from "@/ledger/api/ledger";
import { Button } from "@/ledger/components/controls/button";
import { sourceKeys } from "@/ledger/queries/source-queries";

export const canRetireGithubWebhook = (source: Source) =>
  !showsSampleData && source.kind === "github" && !source.retired;

export function RetireGitHubWebhook({ source }: { readonly source: Source }) {
  const queryClient = useQueryClient();
  const [confirming, setConfirming] = useState(false);
  const retire = useMutation({
    mutationFn: async () => {
      const updated = await ledger("sources.update", {
        id: source.id,
        retire: true,
      });
      if (!updated.retired) {
        throw new Error("GitHub webhook retirement is not available.");
      }
      return updated;
    },
    onSuccess: () =>
      queryClient.invalidateQueries({ queryKey: sourceKeys.all }),
  });
  return (
    <>
      <Button onClick={() => setConfirming(true)} variant="outline">
        Retire webhook
      </Button>
      {confirming ? (
        <ConfirmDialog
          confirmLabel="Retire webhook"
          description={`Avazal will stop receiving events from ${source.name} through this manual webhook. Past events stay visible. This webhook can’t be re-enabled.`}
          onClose={() => setConfirming(false)}
          onConfirm={async () => {
            await retire.mutateAsync();
          }}
          open
          title="Retire manual GitHub webhook?"
          tone="destructive"
        />
      ) : null}
    </>
  );
}
