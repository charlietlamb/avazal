import { SuggestionMenu } from "@avazal/ui/components/suggestion-menu/suggestion-menu";
import type { SuggestionProps } from "@/components/chat/composer/suggestions/suggestion-row";
import { EmojiGlyph } from "@/components/chat/emoji/emoji-glyph";

export function EmojiSuggestion({
  query,
  suggestion: { name },
}: SuggestionProps<"emoji">) {
  return (
    <>
      <SuggestionMenu.Lead className="size-5.5 text-subject leading-none [&_img]:size-5.5 [&_img]:object-contain">
        <EmojiGlyph name={name} />
      </SuggestionMenu.Lead>
      <SuggestionMenu.Name match={query}>{`:${name}:`}</SuggestionMenu.Name>
      <span
        aria-hidden="true"
        className="ml-auto hidden rounded bg-fill-fold px-1 text-xs group-data-highlighted/suggestion:block"
      >
        Enter
      </span>
    </>
  );
}
