import type { StaffAccount, StaffSource } from "@avazal/schema/staff/metrics";
import type { SourceKind } from "@/ledger/api/contract/source";
import { SourceIcon } from "@/ledger/components/source-icon/source-icon";

export const SOURCE_KIND: Readonly<
  Record<StaffSource | StaffAccount, SourceKind>
> = {
  slack: "slack",
  github_app: "github",
  github: "github",
  linear: "linear",
  email: "gmail",
};

export function StaffSourceIcons({
  kinds,
}: {
  readonly kinds: readonly (StaffSource | StaffAccount)[] | null;
}) {
  if (kinds === null || kinds.length === 0) {
    return <span className="text-ink-faint">{kinds ? "None yet" : "—"}</span>;
  }
  return (
    <span className="flex items-center gap-2 text-icon">
      {kinds.map((kind) => (
        <SourceIcon key={kind} kind={SOURCE_KIND[kind]} size={12} />
      ))}
    </span>
  );
}
