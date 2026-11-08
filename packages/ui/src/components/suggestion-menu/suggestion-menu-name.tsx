import {
  SUGGESTION_MATCH,
  SUGGESTION_NAME,
} from "@avazal/ui/lib/styles/overlays/suggestion-menu-styles";
import { splitMatch } from "@avazal/ui/lib/text/split-match";
import { cn } from "@avazal/ui/lib/utils";

export function SuggestionMenuName({
  children,
  className,
  match = "",
}: {
  readonly children: string;
  readonly className?: string;
  readonly match?: string;
}) {
  const parts = splitMatch(children, match);
  return (
    <span className={cn(SUGGESTION_NAME, className)}>
      {parts.before}
      {parts.match === "" ? null : (
        <span className={SUGGESTION_MATCH}>{parts.match}</span>
      )}
      {parts.after}
    </span>
  );
}
