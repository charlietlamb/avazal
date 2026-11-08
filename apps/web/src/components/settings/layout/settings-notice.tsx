import { EmptyState } from "@avazal/ui/components/feedback/empty-state";

export function SettingsNotice({
  description,
  title,
}: {
  readonly description: string;
  readonly title: string;
}) {
  return (
    <EmptyState variant="boxed">
      <EmptyState.Content>
        <EmptyState.Title>{title}</EmptyState.Title>
        <EmptyState.Description>{description}</EmptyState.Description>
      </EmptyState.Content>
    </EmptyState>
  );
}
