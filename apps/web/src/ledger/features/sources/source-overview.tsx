import type { Source } from "@/ledger/api/contract/source";
import { SourceIcon } from "@/ledger/components/source-icon/source-icon";
import { RevealedSecretDialog } from "@/ledger/features/sources/revealed-secret-dialog";
import { SOURCE_KIND_LABEL } from "@/ledger/features/sources/source-kind-label";
import { WebhookDeliveries } from "@/ledger/features/sources/webhook-deliveries";
import { WebhookEndpoint } from "@/ledger/features/sources/webhook-endpoint";
import { WebhookFields } from "@/ledger/features/sources/webhook-fields";
import { WebhookSample } from "@/ledger/features/sources/webhook-sample";
import { WebhookSecret } from "@/ledger/features/sources/webhook-secret";

export function SourceOverview({ source }: { readonly source: Source }) {
  const { webhook } = source;
  return (
    <div className="flex min-w-0 grow basis-0 flex-col overflow-y-auto px-14 pt-9">
      <div className="flex items-center gap-2">
        <SourceIcon className="text-icon" kind={source.kind} size={14} />
        <div className="font-medium text-ink-muted text-label/4.5">
          {SOURCE_KIND_LABEL[source.kind]}
        </div>
      </div>
      <h2 className="mt-2.5 font-semibold text-heading/7.5 text-ink tracking-[-0.02em]">
        {source.name}
      </h2>
      {source.retired ? null : (
        <>
          <div className="mt-7 flex flex-col">
            <WebhookEndpoint url={webhook.url} />
            <WebhookSecret
              secretHint={webhook.secretHint}
              sourceId={source.id}
            />
          </div>
          <RevealedSecretDialog sourceId={source.id} />
        </>
      )}
      {webhook.fields.length > 0 ? (
        <WebhookFields fields={webhook.fields} />
      ) : null}
      <WebhookDeliveries source={source} />
      {source.retired ? null : <WebhookSample url={webhook.url} />}
    </div>
  );
}
