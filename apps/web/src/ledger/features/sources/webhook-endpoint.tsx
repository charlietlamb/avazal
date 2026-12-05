import { DetailRow } from "@/ledger/components/detail-row/detail-row";
import { copyUrlGlyph } from "@/ledger/components/icon/glyphs/common-glyphs";
import { Icon } from "@/ledger/components/icon/icon";
import { MonoText } from "@/ledger/components/mono-text/mono-text";

export function WebhookEndpoint({ url }: { readonly url: string }) {
  return (
    <DetailRow className="h-9" label="URL" labelClassName="w-28">
      <div className="flex h-7.5 items-center gap-2 rounded-md bg-alpha-4 pr-1 pl-2.5 shadow-[inset_0_0_0_0.5px_var(--color-border)]">
        <MonoText>{url}</MonoText>
        <button
          aria-label="Copy URL"
          className="flex size-6 shrink-0 items-center justify-center rounded-sm text-icon outline-none hover:bg-alpha-8 hover:text-ink"
          onClick={() => navigator.clipboard.writeText(url)}
          type="button"
        >
          <Icon glyph={copyUrlGlyph} size={13} />
        </button>
      </div>
    </DetailRow>
  );
}
