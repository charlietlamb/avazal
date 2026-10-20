import { Button } from "@avazal/ui/components/button";
import { EmptyState } from "@avazal/ui/components/empty-state";

export function LabelListEmpty({
  onCreate,
}: {
  readonly onCreate: () => void;
}) {
  return (
    <EmptyState
      action={
        <Button onClick={onCreate} size="mail" variant="brand">
          Create a label
        </Button>
      }
      description="Labels group mail by what it's about, like investors or customers."
      title="No labels yet"
    />
  );
}
