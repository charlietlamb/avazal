import { Button } from "@avazal/ui/components/buttons/button";
import { GithubTriggerPreview } from "@/components/triggers/compose/github-trigger-preview";
import type { TriggerCompose } from "@/triggers/use-trigger-compose";

export function GithubTriggerSetup({
  compose,
}: {
  readonly compose: TriggerCompose;
}) {
  const { github, fresh } = compose.state;
  if (github === null) {
    return null;
  }
  return (
    <div
      className="flex flex-col gap-4 pt-4"
      data-design="github-trigger-setup"
    >
      <GithubTriggerPreview
        pending={!fresh}
        prompt={compose.prompt.state.value.text}
        reply={github.reply}
      />
      <div className="flex items-center justify-between gap-2">
        <p className="text-ink-muted text-xs">
          GitHub triggers can’t be saved yet. This draft won’t survive a reload.
        </p>
        <Button onClick={compose.actions.discard} size="sm" variant="ghost">
          Cancel
        </Button>
      </div>
    </div>
  );
}
