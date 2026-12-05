import type { Source } from "@/api/contract/source";
import { SourceIcon } from "@/components/source-icon/source-icon";
import { RevealedSecretDialog } from "@/features/sources/revealed-secret-dialog";
import { SOURCE_KIND_LABEL } from "@/features/sources/source-kind-label";
import { WebhookDeliveries } from "@/features/sources/webhook-deliveries";
import { WebhookEndpoint } from "@/features/sources/webhook-endpoint";
import { WebhookFields } from "@/features/sources/webhook-fields";
import { WebhookSample } from "@/features/sources/webhook-sample";
import { WebhookSecret } from "@/features/sources/webhook-secret";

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
      {webhook ? (
        <>
          <div className="mt-7 flex flex-col">
            <WebhookEndpoint url={webhook.url} />
            <WebhookSecret
              secretHint={webhook.secretHint}
              sourceId={source.id}
            />
          </div>
          <RevealedSecretDialog sourceId={source.id} />
          <WebhookFields fields={webhook.fields} />
          <WebhookDeliveries sourceId={source.id} />
          <WebhookSample url={webhook.url} />
        </>
      ) : null}
    </div>
  );
}
