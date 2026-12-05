import type { Account } from "@/ledger/api/contract/person";
import { SourceIcon } from "@/ledger/components/source-icon/source-icon";
import { TruncatedText } from "@/ledger/components/truncated-text/truncated-text";

export function AccountValue({ account }: { readonly account: Account }) {
  return (
    <span className="flex min-w-0 items-center gap-1.75 text-icon">
      <SourceIcon kind={account.kind} size={14} />
      <TruncatedText className="text-ink text-label/4.5">
        {account.handle}
      </TruncatedText>
    </span>
  );
}
