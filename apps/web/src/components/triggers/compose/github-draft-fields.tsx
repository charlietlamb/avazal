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
    <div className="flex flex-col gap-2 px-3.5 pt-1 pb-3 text-xs">
      <section
        aria-label="Inferred from prompt"
        className="flex flex-wrap items-center gap-x-2 gap-y-1"
      >
        <span className="font-medium text-ink-muted">Inferred from prompt</span>
        <span className="flex items-center gap-1.5 text-ink-secondary">
          <GithubLogoIcon aria-hidden="true" className="size-3.5" />
          GitHub · PR merged
        </span>
      </section>
      <fieldset
        aria-label="Scope selections"
        className="flex flex-wrap items-center gap-1.5 border-subtle border-t pt-2"
      >
        <span className="mr-0.5 font-medium text-ink-muted">
          Scope selections
        </span>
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
        <span className="px-1 text-ink-muted">
          Installation name unavailable
        </span>
      </fieldset>
    </div>
  );
}
