import type { GithubDraftReply } from "@avazal/schema/ambient/triggers/github-draft";
import { GithubLogoIcon } from "@phosphor-icons/react";
import { GithubDraftPicker } from "@/components/triggers/compose/github-draft-picker";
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
  const { options, draft } = reply ?? {};
  const repo = options?.repositories.find(
    ({ id, installationId }) =>
      draft?.repositoryIds?.[0] === id &&
      draft.installationId === installationId
  );
  const branch = repo?.baseRefs.find((ref) => draft?.baseRefs?.[0] === ref);
  const project = options?.projects.find(
    ({ id }) => draft?.projectScope === id
  );
  return (
    <div className="flex min-h-9 flex-wrap items-center gap-1.5 px-2 pt-1 pb-2">
      <span className="flex items-center gap-1.5 px-1 text-ink-secondary text-label">
        <GithubLogoIcon className="size-3.5" />
        GitHub · PR merged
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
    </div>
  );
}
