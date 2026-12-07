import { endpointOf, type Source } from "@/ledger/api/contract/source";
import { RevealedSecretDialog } from "@/ledger/features/sources/revealed-secret-dialog";
import { WebhookDeliveries } from "@/ledger/features/sources/webhook-deliveries";
import { WebhookEndpoint } from "@/ledger/features/sources/webhook-endpoint";
import { WebhookFields } from "@/ledger/features/sources/webhook-fields";
import { WebhookSample } from "@/ledger/features/sources/webhook-sample";
import { WebhookSecret } from "@/ledger/features/sources/webhook-secret";

export function WebhookSourceDetails({ source }: { readonly source: Source }) {
  const webhook = endpointOf(source);
  if (webhook === undefined) {
    return null;
  }
  return (
    <>
      <div className="mt-7 flex flex-col">
        <WebhookEndpoint url={webhook.url} />
        <WebhookSecret secretHint={webhook.secretHint} sourceId={source.id} />
      </div>
      <RevealedSecretDialog sourceId={source.id} />
      {webhook.fields.length > 0 ? (
        <WebhookFields fields={webhook.fields} />
      ) : null}
      <WebhookDeliveries source={source} />
      <WebhookSample url={webhook.url} />
    </>
  );
}
