import { EmptyState } from "@avazal/ui/components/feedback/empty-state";
import type { Icon } from "@phosphor-icons/react";
import type { ComponentProps, ReactNode } from "react";

export function TableMessage({
  action,
  description,
  glyph: Glyph,
  title,
  tone,
}: {
  readonly action?: ReactNode;
  readonly description?: string;
  readonly glyph?: Icon;
  readonly title: string;
  readonly tone?: ComponentProps<typeof EmptyState.Art>["tone"];
}) {
  return (
    <EmptyState className="w-full" data-design="todo-empty" variant="table">
      {Glyph === undefined ? null : (
        <EmptyState.Art tone={tone}>
          <Glyph weight="bold" />
        </EmptyState.Art>
      )}
      <EmptyState.Title>{title}</EmptyState.Title>
      {description === undefined ? null : (
        <EmptyState.Description>{description}</EmptyState.Description>
      )}
      {action === undefined ? null : (
        <EmptyState.Actions>{action}</EmptyState.Actions>
      )}
    </EmptyState>
  );
}
