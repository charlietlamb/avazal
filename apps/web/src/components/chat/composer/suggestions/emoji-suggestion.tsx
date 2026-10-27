import { SuggestionMenu } from "@avazal/ui/components/suggestion-menu";
import type { SuggestionProps } from "@/components/chat/composer/suggestions/suggestion-row";
import { EmojiGlyph } from "@/components/chat/emoji-glyph";

export function EmojiSuggestion({
  query,
  suggestion: { custom, name },
}: SuggestionProps<"emoji">) {
  return (
    <>
      <SuggestionMenu.Lead className="text-sm leading-4.5">
        <EmojiGlyph name={name} />
      </SuggestionMenu.Lead>
      <SuggestionMenu.Name match={query}>{`:${name}:`}</SuggestionMenu.Name>
      {custom ? <SuggestionMenu.Detail>Custom</SuggestionMenu.Detail> : null}
    </>
  );
}
