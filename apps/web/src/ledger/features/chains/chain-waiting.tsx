import type { ChainWaitingRow } from "@/ledger/api/contract/chain";
import { AsideRow } from "@/ledger/components/aside-section/aside-row";
import { AsideSection } from "@/ledger/components/aside-section/aside-section";
import { PersonAvatar } from "@/ledger/components/person-avatar/person-avatar";
import { firstName } from "@/ledger/features/inbox/inbox-phrase";

const NEEDS = {
  reply: "Needs reply",
  decide: "Needs review",
  tell: "Needs telling",
} as const;

export function ChainWaiting({
  rows,
}: {
  readonly rows: readonly ChainWaitingRow[];
}) {
  if (rows.length === 0) {
    return null;
  }
  return (
    <AsideSection className="pt-5" count={rows.length} label="Waiting">
      {rows.map(({ id, asker, addressee, shownAs }) => (
        <AsideRow
          detail={shownAs === undefined ? "Answered" : NEEDS[shownAs]}
          key={id}
          label={`${firstName(asker.name)} asked ${firstName(addressee.name)}`}
          leading={<PersonAvatar person={asker} size={16} />}
        />
      ))}
    </AsideSection>
  );
}
