import { Button } from "@avazal/ui/components/buttons/button";
import { GithubTriggerPreview } from "@/components/triggers/compose/github-trigger-preview";
import { CARD, CARD_ROW } from "@/components/triggers/trigger-card";
import type { TriggerCompose } from "@/triggers/use-trigger-compose";

const UPDATES = [
  ["Clear match", "Attach the pull request to one Todo item.", "Link the PR"],
  [
    "Unclear match",
    "Don’t change the item until someone reviews it.",
    "Ask in Todo",
  ],
  ["Mark task done", "Linking a PR does not change task status.", "Off"],
] as const;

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
      <ul aria-label="Todo updates" className={CARD}>
        {UPDATES.map(([label, description, value]) => (
          <li className={CARD_ROW} key={label}>
            <div className="flex min-h-12 items-center justify-between gap-3 px-3 py-2">
              <div className="min-w-0">
                <h3 className="text-ink text-label">{label}</h3>
                <p className="text-ink-muted text-xs">{description}</p>
              </div>
              <span className="shrink-0 rounded-control bg-chip px-2 py-1 text-ink-secondary text-xs">
                {value}
              </span>
            </div>
          </li>
        ))}
      </ul>
      <GithubTriggerPreview
        pending={!fresh}
        prompt={compose.prompt.state.value.text}
        reply={github.reply}
      />
      <div className="flex justify-end gap-2">
        <Button onClick={compose.actions.discard} size="sm" variant="ghost">
          Cancel
        </Button>
        <Button
          disabled
          size="sm"
          title="Creating GitHub triggers isn’t available yet"
          variant="brand"
        >
          Create trigger
        </Button>
      </div>
    </div>
  );
}
