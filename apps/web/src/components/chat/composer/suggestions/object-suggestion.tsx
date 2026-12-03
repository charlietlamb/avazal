import { SuggestionMenu } from "@avazal/ui/components/suggestion-menu/suggestion-menu";
import { TodoStatusIcon } from "@avazal/ui/components/todo-status/todo-status-icon";
import { createElement } from "react";
import type { SuggestionProps } from "@/components/chat/composer/suggestions/suggestion-row";
import { browserTimeZone } from "@/lib/browser-time-zone";
import { objectKind } from "@/objects/object-kinds";
import { referenceStatus } from "@/tasks/todo-status";

export function ObjectSuggestion({
  query,
  suggestion: { summary },
}: SuggestionProps<"object">) {
  const kind = objectKind(summary);
  const status = referenceStatus(summary);
  const detail = kind.detail(summary, new Date(), browserTimeZone());
  return (
    <>
      <SuggestionMenu.Lead>
        {status === null ? (
          createElement(kind.icon(summary), { weight: "bold" })
        ) : (
          <TodoStatusIcon label={status.label} status={status.group} />
        )}
      </SuggestionMenu.Lead>
      <SuggestionMenu.Name match={query}>
        {kind.label(summary)}
      </SuggestionMenu.Name>
      <SuggestionMenu.Detail>
        {detail === null ? kind.noun : `${kind.noun} · ${detail}`}
      </SuggestionMenu.Detail>
    </>
  );
}
