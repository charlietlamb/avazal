import type { Source } from "@/ledger/api/contract/source";
import { Panel } from "@/ledger/components/panel/panel";
import { SourceIcon } from "@/ledger/components/source-icon/source-icon";
import { EditScopeButton } from "@/ledger/features/sources/edit-scope-button";
import { SlackScopeDialog } from "@/ledger/features/sources/slack-scope-dialog";
import { SOURCE_KIND_LABEL } from "@/ledger/features/sources/source-kind-label";
import { WebhookSourceDetails } from "@/ledger/features/sources/webhook-source-details";

export function SourceOverview({ source }: { readonly source: Source }) {
  return (
    <Panel.Main>
      <div className="flex items-center gap-2">
        <SourceIcon className="text-icon" kind={source.kind} size={14} />
        <div className="font-medium text-ink-muted text-label/4.5">
          {SOURCE_KIND_LABEL[source.kind]}
        </div>
      </div>
      <h2 className="wrap-anywhere mt-2.5 min-w-0 font-semibold text-heading/7.5 text-ink tracking-[-0.02em]">
        {source.name}
      </h2>
      {source.kind === "slack" ? (
        <EditScopeButton
          dialog={(open, onOpenChange) => (
            <SlackScopeDialog
              confirmLabel="Save"
              onOpenChange={onOpenChange}
              open={open}
              sourceId={source.id}
            />
          )}
          label="Edit channels"
        />
      ) : (
        <WebhookSourceDetails source={source} />
      )}
    </Panel.Main>
  );
}
