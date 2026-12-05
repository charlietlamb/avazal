import type { Account } from "@/ledger/api/contract/person";
import { SourceIcon } from "@/ledger/components/source-icon/source-icon";

export function AccountChip({ account }: { readonly account: Account }) {
  return (
    <span className="flex h-5.5 items-center gap-1.25 rounded-sm bg-alpha-4 px-1.75 font-medium text-ink-body text-xs/4 shadow-[inset_0_0_0_1px_var(--color-border)]">
      <SourceIcon kind={account.kind} size={12} />
      {account.handle}
    </span>
  );
}
