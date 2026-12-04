import type { LinkedPerson } from "@/api/contract/person";
import { IconButton } from "@/components/controls/icon-button";
import { moreGlyph } from "@/components/icon/glyphs/common-glyphs";
import { PersonAvatar } from "@/components/person-avatar/person-avatar";
import { Settings } from "@/features/settings/layout/settings";
import { AccountChip } from "@/features/settings/people/account-chip";

export function LinkedRow({ linked }: { readonly linked: LinkedPerson }) {
  return (
    <Settings.Item>
      <PersonAvatar person={linked.person} />
      <span className="w-37.5 shrink-0 font-medium text-ink text-label/4.5">
        {linked.person.name}
      </span>
      <div className="flex min-w-0 grow basis-0 items-center gap-1.5">
        {linked.accounts.map((account) => (
          <AccountChip account={account} key={account.key} />
        ))}
      </div>
      <IconButton aria-label="More" glyph={moreGlyph} />
    </Settings.Item>
  );
}
