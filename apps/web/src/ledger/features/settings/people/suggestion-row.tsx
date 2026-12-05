import type { IdentitySuggestion } from "@/ledger/api/contract/person";
import { Button } from "@/ledger/components/controls/button";
import { arrowRightGlyph } from "@/ledger/components/icon/glyphs/common-glyphs";
import { Icon } from "@/ledger/components/icon/icon";
import { PersonAvatar } from "@/ledger/components/person-avatar/person-avatar";
import { SourceIcon } from "@/ledger/components/source-icon/source-icon";
import { useDismissSuggestion } from "@/ledger/features/people/use-dismiss-suggestion";
import { useLinkAccount } from "@/ledger/features/people/use-link-account";
import { Settings } from "@/ledger/features/settings/layout/settings";

export function SuggestionRow({
  suggestion,
}: {
  readonly suggestion: IdentitySuggestion;
}) {
  const link = useLinkAccount();
  const dismiss = useDismissSuggestion();

  return (
    <Settings.Item>
      <div className="flex w-5 shrink-0 items-center justify-center">
        <SourceIcon kind={suggestion.account.kind} size={14} />
      </div>
      <span className="w-37.5 shrink-0 text-ink-body text-label/4.5">
        {suggestion.account.handle}
      </span>
      <Icon className="text-icon" glyph={arrowRightGlyph} size={14} />
      <PersonAvatar className="ml-1.5" person={suggestion.person} />
      <span className="grow basis-0 font-medium text-ink text-label/4.5">
        {suggestion.person.name}
      </span>
      <Button
        className="px-2"
        onClick={() => dismiss.mutate(suggestion.id)}
        variant="ghost"
      >
        Dismiss
      </Button>
      <Button
        onClick={() =>
          link.mutate({
            accountKey: suggestion.account.key,
            personId: suggestion.person.id,
          })
        }
        variant="outline"
      >
        Link
      </Button>
    </Settings.Item>
  );
}
