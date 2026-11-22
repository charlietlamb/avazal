import type { LabelView } from "@avazal/schema/ambient/api";
import { EmptyState } from "@avazal/ui/components/feedback/empty-state";
import { AmbientLabelsTable } from "@/components/dev/ambient/ambient-labels-table";

function Message({
  description,
  title,
}: {
  readonly description: string;
  readonly title: string;
}) {
  return (
    <EmptyState variant="table">
      <EmptyState.Content>
        <EmptyState.Title>{title}</EmptyState.Title>
        <EmptyState.Description>{description}</EmptyState.Description>
      </EmptyState.Content>
    </EmptyState>
  );
}

export function AmbientLabelsBody({
  failed,
  labels,
}: {
  readonly failed: boolean;
  readonly labels: readonly LabelView[] | undefined;
}) {
  if (failed) {
    return (
      <Message
        description="Sign in against a local server to read live labels."
        title="Labels didn't load"
      />
    );
  }
  if (labels === undefined) {
    return <Message description="Reading the last 24 hours." title="Loading" />;
  }
  if (labels.length === 0) {
    return (
      <Message
        description="Live chat and mail messages appear here once classified."
        title="No labels yet"
      />
    );
  }
  return <AmbientLabelsTable labels={labels} />;
}
