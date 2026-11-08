import { SuggestionMenu } from "@avazal/ui/components/suggestion-menu/suggestion-menu";
import { plural } from "@avazal/ui/lib/text/plural";
import { UsersThreeIcon } from "@phosphor-icons/react";
import type { SuggestionProps } from "@/components/chat/composer/suggestions/suggestion-row";

export function GroupSuggestion({
  query,
  suggestion: { group },
}: SuggestionProps<"group">) {
  return (
    <>
      <SuggestionMenu.Lead>
        <UsersThreeIcon weight="bold" />
      </SuggestionMenu.Lead>
      <SuggestionMenu.Name match={query}>{group.handle}</SuggestionMenu.Name>
      <SuggestionMenu.Detail>
        {plural(group.memberIds.length, "person", "people")}
      </SuggestionMenu.Detail>
    </>
  );
}
