import { CreateTrigger } from "@/components/triggers/compose/create-trigger";
import { useTriggersBackend } from "@/triggers/triggers-backend";

export function TriggersListHead({
  linked,
}: {
  readonly linked: string | undefined;
}) {
  if (useTriggersBackend().layout === "dialog") {
    return <div className="h-4" />;
  }
  return (
    <div className="pt-4 pb-6">
      <CreateTrigger examples={false} linked={linked} />
    </div>
  );
}
