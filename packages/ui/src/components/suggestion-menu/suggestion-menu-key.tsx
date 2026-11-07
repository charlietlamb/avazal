import { Kbd } from "@avazal/ui/components/kbd";
import { SUGGESTION_KEY } from "@avazal/ui/lib/styles/overlays/suggestion-menu-styles";

export function SuggestionMenuKey({
  children,
  keys,
}: {
  readonly children: string;
  readonly keys: string;
}) {
  return (
    <span className={SUGGESTION_KEY}>
      <Kbd>{keys}</Kbd>
      {children}
    </span>
  );
}
