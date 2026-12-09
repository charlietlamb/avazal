import { isConnection, type Source } from "@/ledger/api/contract/source";
import { Panel } from "@/ledger/components/panel/panel";
import { SourceIcon } from "@/ledger/components/source-icon/source-icon";
import { ConnectionScopeDialog } from "@/ledger/features/sources/connection-scope-dialog";
import { ownsConnection } from "@/ledger/features/sources/connection-state";
import { EditScopeButton } from "@/ledger/features/sources/edit-scope-button";
import { SOURCE_KIND_LABEL } from "@/ledger/features/sources/source-kind-label";
import { senderLabel, senderOf } from "@/ledger/features/sources/source-sender";
import { TARGET_COPY } from "@/ledger/features/sources/target-item";
import { isPersonal } from "@/ledger/features/sources/use-connect";
import { useManager } from "@/ledger/features/sources/use-manager";
import { WebhookSourceDetails } from "@/ledger/features/sources/webhook-source-details";

export function SourceOverview({ source }: { readonly source: Source }) {
  const manager = useManager();
  return (
    <Panel.Main>
      <div className="flex items-center gap-2">
        <SourceIcon
          className="rounded-xs text-icon"
          kind={source.kind}
          logo={senderOf(source)?.logo}
          size={14}
        />
        <div className="font-medium text-ink-muted text-label/4.5">
          {senderLabel(source) ?? SOURCE_KIND_LABEL[source.kind]}
        </div>
      </div>
      <h2 className="wrap-anywhere mt-2.5 min-w-0 font-semibold text-heading/7.5 text-ink tracking-[-0.02em]">
        {source.name}
      </h2>
      {isConnection(source) ? (
        (manager || isPersonal(source.kind)) &&
        ownsConnection(source) && (
          <EditScopeButton
            dialog={(open, onOpenChange) => (
              <ConnectionScopeDialog
                confirmLabel="Save"
                onOpenChange={onOpenChange}
                open={open}
                source={source}
              />
            )}
            label={TARGET_COPY[source.kind].edit}
          />
        )
      ) : (
        <WebhookSourceDetails source={source} />
      )}
    </Panel.Main>
  );
}
