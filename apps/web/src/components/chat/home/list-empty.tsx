import { EmptyState } from "@avazal/ui/components/feedback/empty-state";
import type { Icon } from "@phosphor-icons/react";
import type { ComponentProps, ReactNode } from "react";

export function ListEmpty({
  action,
  description,
  glyph: Glyph,
  title,
  tone,
}: {
  readonly action?: ReactNode;
  readonly description?: ReactNode;
  readonly glyph: Icon;
  readonly title: ReactNode;
  readonly tone?: ComponentProps<typeof EmptyState.Art>["tone"];
}) {
  return (
    <EmptyState variant="list">
      <EmptyState.Art tone={tone}>
        <Glyph weight="bold" />
      </EmptyState.Art>
      <EmptyState.Content>
        <EmptyState.Title>{title}</EmptyState.Title>
        {description === undefined ? null : (
          <EmptyState.Description>{description}</EmptyState.Description>
        )}
      </EmptyState.Content>
      {action === undefined ? null : (
        <EmptyState.Actions>{action}</EmptyState.Actions>
      )}
    </EmptyState>
  );
}
