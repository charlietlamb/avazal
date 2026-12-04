import type { Account } from "@/api/contract/person";
import { SourceIcon } from "@/components/source-icon/source-icon";

export function AccountValue({ account }: { readonly account: Account }) {
  return (
    <span className="flex items-center gap-1.75 text-icon">
      <SourceIcon kind={account.kind} size={14} />
      <span className="text-ink text-label/4.5">{account.handle}</span>
    </span>
  );
}
