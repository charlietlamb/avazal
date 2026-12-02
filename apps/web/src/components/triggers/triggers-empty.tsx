import { cn } from "@avazal/ui/lib/utils";
import { ComposeExamples } from "@/components/triggers/compose/compose-examples";
import { TriggerComposer } from "@/components/triggers/compose/trigger-composer";
import { TriggersFrame } from "@/components/triggers/triggers-frame";
import { useCreateTrigger } from "@/triggers/use-create-trigger";

export function TriggersEmpty({
  describe,
}: {
  readonly describe: string | undefined;
}) {
  const compose = useCreateTrigger(describe);
  const github = compose.state.github !== null;
  return (
    <TriggersFrame
      onBack={github ? compose.actions.discard : undefined}
      title={github ? "New trigger" : "Triggers"}
    >
      <div
        className={cn(
          "no-scrollbar flex min-h-0 flex-1 justify-center overflow-y-auto px-6 pb-12",
          github ? "pt-4" : "pt-30"
        )}
        data-design="triggers-empty"
      >
        <div
          className={cn("flex w-full min-w-0 flex-col", !github && "max-w-180")}
        >
          <TriggerComposer compose={compose} />
          {compose.prompt.state.value.text.trim() === "" ? (
            <ComposeExamples
              onDismiss={compose.prompt.actions.focus}
              onPick={compose.actions.pick}
            />
          ) : null}
        </div>
      </div>
    </TriggersFrame>
  );
}
