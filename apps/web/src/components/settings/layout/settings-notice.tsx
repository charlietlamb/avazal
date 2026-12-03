import { EmptyState } from "@avazal/ui/components/feedback/empty-state";

export function SettingsNotice({ title }: { readonly title: string }) {
  return (
    <EmptyState variant="boxed">
      <EmptyState.Content>
        <EmptyState.Title>{title}</EmptyState.Title>
      </EmptyState.Content>
    </EmptyState>
  );
}
