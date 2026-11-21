import type { WorkItem } from "@avazal/schema/tasks/work";
import type {
  WorkDevelopment,
  WorkDevelopmentDetail,
} from "@avazal/schema/tasks/work-development";
import { Button } from "@avazal/ui/components/buttons/button";
import { PlusIcon } from "@phosphor-icons/react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useChatDirectory } from "@/components/chat/shell/chat-context";
import { GithubPicker } from "@/components/tasks/github/github-picker";
import { PANE_NOTE, PaneSection } from "@/components/tasks/pane/pane-section";
import {
  DevelopmentLink,
  PullChoices,
  SelectedPull,
} from "@/components/tasks/pane/task-development-rows";
import {
  type DevelopmentSuggestion,
  SuggestionRow,
  useDevelopmentSuggestion,
} from "@/components/tasks/pane/task-development-suggestion";
import { TaskMergeRule } from "@/components/tasks/pane/task-merge-rule";
import { useTasks } from "@/components/tasks/tasks-context";
import { INLINE_ERRORS } from "@/errors/error-policy";
import { hasStatus } from "@/lib/network/api";
import { tasksKey } from "@/tasks/api/tasks-queries";
import { workDetailQuery } from "@/tasks/api/work-detail";
import {
  chooseWorkPull,
  linkWorkDevelopment,
  unlinkWorkDevelopment,
} from "@/tasks/api/work-development";

const linkError = (error: unknown) => {
  if (hasStatus(error, 400)) {
    return "Enter a GitHub branch or pull request URL.";
  }
  if (hasStatus(error, 403)) {
    return "Couldn’t verify that link. Check repository access and the URL.";
  }
  if (hasStatus(error, 409)) {
    return "The link changed. Try again.";
  }
  return "Couldn’t reach GitHub. Try again.";
};

const openPulls = (development: WorkDevelopment) =>
  development.pulls.filter(({ state }) => state === "open");

const isVerifiedDevelopment = (
  development: WorkDevelopmentDetail | undefined
): development is WorkDevelopment =>
  development?.kind === "branch" || development?.kind === "pull";

const mergeDetail = (
  enabled: boolean,
  development: WorkDevelopmentDetail | undefined
) => {
  if (!enabled) {
    return "Complete when a linked PR merges.";
  }
  if (!development) {
    return "Waiting for a linked branch.";
  }
  if (development.kind === "unavailable") {
    return "Watching paused. Check GitHub access.";
  }
  const pull = development.pulls.find(
    ({ id }) => id === development.selectedPullId
  );
  if (pull?.state === "merged" && !development.selectionDisputed) {
    return `#${pull.number} merged into ${pull.base}.`;
  }
  if (
    (development.branchAbsenceVerified && !development.selectionDisputed) ||
    development.branchesDeleted ||
    development.attention
  ) {
    return "Link a branch or pull request to resume watching.";
  }
  const pulls = openPulls(development);
  const selected = pulls.find(({ id }) => id === development.selectedPullId);
  if (selected) {
    return `When #${selected.number} merges into ${selected.base}.`;
  }
  if (pulls.length > 0) {
    return "Choose a pull request to watch.";
  }
  return "Waiting for a pull request.";
};

type Change =
  | { readonly kind: "link"; readonly url: string }
  | {
      readonly kind: "choose";
      readonly pullId: string;
      readonly version: number;
    }
  | { readonly kind: "unlink"; readonly version: number };

const canChoosePull = (development: WorkDevelopment) =>
  (!development.branchAbsenceVerified || development.selectionDisputed) &&
  !development.branchesDeleted &&
  !development.attention &&
  !development.selectedPullId;

function DevelopmentActions({
  busy,
  link,
  onChange,
  suggestion,
}: {
  readonly busy: boolean;
  readonly link: WorkDevelopmentDetail | null | undefined;
  readonly onChange: (change: Change) => void;
  readonly suggestion: DevelopmentSuggestion;
}) {
  if (link) {
    return (
      <>
        <GithubPicker onPick={({ url }) => onChange({ kind: "link", url })}>
          <Button disabled={busy} size="sm" variant="quiet">
            Change
          </Button>
        </GithubPicker>
        <Button
          disabled={busy}
          onClick={() => onChange({ kind: "unlink", version: link.version })}
          size="sm"
          variant="quiet"
        >
          Unlink
        </Button>
      </>
    );
  }
  return (
    <>
      {link === null && (
        <Button
          disabled={busy || suggestion.busy}
          onClick={() => suggestion.suggest.mutate()}
          size="sm"
          variant="quiet"
        >
          {suggestion.suggest.isPending ? "Looking…" : "Suggest"}
        </Button>
      )}
      <GithubPicker onPick={({ url }) => onChange({ kind: "link", url })}>
        <Button disabled={busy} size="sm" variant="quiet">
          <PlusIcon />
          Link branch or PR
        </Button>
      </GithubPicker>
    </>
  );
}

export function TaskDevelopment({ work }: { readonly work: WorkItem }) {
  const {
    source: { ref },
  } = useTasks();
  const { workspaceId } = useChatDirectory();
  const client = useQueryClient();
  const query = workDetailQuery(work.id, ref.conversationId);
  const read = useQuery({
    ...query,
    select: ({ development, automation }) => ({ development, automation }),
  });
  const link = read.data?.development;
  const rule = read.data?.automation;
  const development = isVerifiedDevelopment(link) ? link : null;
  const publish = (value: WorkDevelopment | null) => {
    client.setQueryData(
      query.queryKey,
      (item) => item && { ...item, development: value }
    );
    return Promise.all([
      client.invalidateQueries({ queryKey: query.queryKey }),
      client.invalidateQueries({
        queryKey: tasksKey({ workspaceId, ...ref }),
        exact: true,
      }),
    ]);
  };
  const mutation = useMutation({
    meta: INLINE_ERRORS,
    mutationFn: (change: Change) => {
      switch (change.kind) {
        case "link":
          return linkWorkDevelopment(
            work.id,
            ref.conversationId,
            change.url,
            link?.version ?? null
          );
        case "choose":
          return chooseWorkPull(
            work.id,
            ref.conversationId,
            change.pullId,
            change.version
          );
        case "unlink":
          return unlinkWorkDevelopment(
            work.id,
            ref.conversationId,
            change.version
          ).then(() => null);
        default:
          return change satisfies never;
      }
    },
    onSuccess: publish,
    onError: () => client.invalidateQueries({ queryKey: query.queryKey }),
  });
  const suggestion = useDevelopmentSuggestion({
    conversationId: ref.conversationId,
    id: work.id,
    onConfirm: publish,
  });
  const choices =
    development && canChoosePull(development) ? openPulls(development) : [];
  return (
    <PaneSection
      action={
        <DevelopmentActions
          busy={read.isPending || mutation.isPending}
          link={link}
          onChange={(change) => mutation.mutate(change)}
          suggestion={suggestion}
        />
      }
      label="GitHub"
    >
      {development && <DevelopmentLink development={development} />}
      {link?.kind === "unavailable" && (
        <p className={PANE_NOTE}>GitHub access unavailable</p>
      )}
      {development && <SelectedPull development={development} />}
      {development && choices.length > 0 && (
        <PullChoices
          disabled={mutation.isPending}
          onChoose={(pull) =>
            mutation.mutate({
              kind: "choose",
              pullId: pull.id,
              version: development.version,
            })
          }
          pulls={choices}
        />
      )}
      {read.isError || mutation.isError ? (
        <p className={PANE_NOTE} role="alert">
          {mutation.isError
            ? linkError(mutation.error)
            : "Couldn’t load the development link. Try again."}
        </p>
      ) : null}
      {link === null && (
        <SuggestionRow disabled={mutation.isPending} suggestion={suggestion} />
      )}
      <TaskMergeRule
        detailFor={(enabled) => mergeDetail(enabled, link)}
        work={
          rule && rule.revision >= work.mergeRule.revision
            ? { ...work, mergeRule: rule }
            : work
        }
      />
    </PaneSection>
  );
}
