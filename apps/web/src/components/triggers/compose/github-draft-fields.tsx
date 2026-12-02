import type { GithubDraftReply } from "@avazal/schema/ambient/triggers/github-draft";
import { GithubLogoIcon } from "@phosphor-icons/react";
import { GithubDraftPicker } from "@/components/triggers/compose/github-draft-picker";
import { githubDraftChoices } from "@/triggers/github-draft-choices";
import type { GithubDraftActions } from "@/triggers/use-github-trigger-draft";

const choice = (id: string, label = id) => ({ key: id, value: id, label });

export function GithubDraftFields({
  reply,
  actions,
  pending,
}: {
  readonly reply: GithubDraftReply | null;
  readonly actions: GithubDraftActions;
  readonly pending: boolean;
}) {
  const { branch, project, repo } = githubDraftChoices(reply);
  const options = reply?.options;
  return (
    <div className="flex min-h-9 flex-wrap items-center gap-1.5 px-2 pt-1 pb-2">
      <div className="flex items-center gap-2 px-1 text-xs">
        <span className="text-ink-muted">Inferred from prompt</span>
        <span className="flex items-center gap-1.5 text-ink-secondary">
          <GithubLogoIcon className="size-3.5" />
          GitHub · PR merged
        </span>
      </div>
      <GithubDraftPicker
        choices={(options?.repositories ?? []).map((item) => ({
          key: `${item.installationId}:${item.id}`,
          label: item.label,
          value: item,
        }))}
        disabled={pending}
        label="Repository"
        onChange={({ id, installationId }) =>
          actions.repository(installationId, id)
        }
        value={repo?.label}
      />
      <GithubDraftPicker
        choices={(repo?.baseRefs ?? []).map((ref) => choice(ref))}
        disabled={pending}
        label="Base branch"
        onChange={actions.branch}
        value={branch}
      />
      <GithubDraftPicker
        choices={(options?.projects ?? []).map(({ id, label }) =>
          choice(id, label)
        )}
        disabled={pending}
        label="Task project"
        onChange={actions.project}
        value={project?.label}
      />
      <span className="px-1 text-ink-muted text-xs">
        Installation name unavailable
      </span>
    </div>
  );
}
