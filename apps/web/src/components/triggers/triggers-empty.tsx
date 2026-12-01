import { CreateTrigger } from "@/components/triggers/compose/create-trigger";

export function TriggersEmpty({
  describe,
}: {
  readonly describe: string | undefined;
}) {
  return (
    <div
      className="no-scrollbar flex min-h-0 flex-1 justify-center overflow-y-auto px-6 pt-30 pb-12"
      data-design="triggers-empty"
    >
      <div className="flex w-full max-w-180 flex-col">
        <CreateTrigger examples linked={describe} />
      </div>
    </div>
  );
}
