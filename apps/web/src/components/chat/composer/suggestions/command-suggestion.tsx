import { SuggestionMenu } from "@avazal/ui/components/suggestion-menu/suggestion-menu";
import type { SuggestionProps } from "@/components/chat/composer/suggestions/suggestion-row";

export function CommandSuggestion({
  query,
  suggestion: { command },
}: SuggestionProps<"command">) {
  const detail = [command.usage, command.app ?? command.description]
    .filter(Boolean)
    .join(" · ");
  return (
    <>
      <SuggestionMenu.Name match={`/${query}`}>
        {command.name}
      </SuggestionMenu.Name>
      {detail === "" ? null : (
        <SuggestionMenu.Detail>{detail}</SuggestionMenu.Detail>
      )}
    </>
  );
}
