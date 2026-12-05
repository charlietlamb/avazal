import { CopyButton } from "@avazal/ui/components/buttons/copy-button";
import { DetailRow } from "@/ledger/components/detail-row/detail-row";

export function WebhookEndpoint({ url }: { readonly url: string }) {
  return (
    <DetailRow className="h-9" label="URL" labelClassName="w-28">
      <div className="flex h-7.5 min-w-0 items-center gap-2 rounded-md bg-alpha-4 pr-1 pl-2.5 shadow-[inset_0_0_0_0.5px_var(--color-border)]">
        <span className="truncate font-mono text-ink text-xs/4">{url}</span>
        <CopyButton label="Copy URL" size="inline" value={url} />
      </div>
    </DetailRow>
  );
}
