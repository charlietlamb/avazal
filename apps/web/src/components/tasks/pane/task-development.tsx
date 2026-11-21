import type { WorkItem } from "@avazal/schema/tasks/work";
import type {
  WorkDevelopment,
  WorkDevelopmentDetail,
} from "@avazal/schema/tasks/work-development";
import { Button } from "@avazal/ui/components/buttons/button";
import { cn } from "@avazal/ui/lib/utils";
import {
  GitBranchIcon,
  GitMergeIcon,
  GitPullRequestIcon,
  PlusIcon,
} from "@phosphor-icons/react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useChatDirectory } from "@/components/chat/shell/chat-context";
import { GithubPicker } from "@/components/tasks/github/github-picker";
import {
  PANE_NOTE,
  PaneSection,
} from "@/components/tasks/pane/pane-section";
import {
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

function VerifiedDevelopment({
  development,
}: {
  readonly development: WorkDevelopment;
}) {
  const pull =
    development.pulls.find(({ id }) => id === development.selectedPullId) ??
    development.pulls[0];
  const label =
    development.kind === "pull" && pull
      ? `#${pull.number}`
      : development.branch;
  const Icon = development.kind === "pull" ? GitPullRequestIcon : GitBranchIcon;
  return (
    <div className="flex min-w-0 flex-1 items-center gap-2 text-label">
      <span className="w-24 shrink-0 text-ink-muted text-xs">
        {development.kind === "pull" ? "Pull request" : "Branch"}
      </span>
      <Icon aria-hidden className="size-3.5 shrink-0 text-ink-muted" />
      <a
        className="min-w-0 max-w-[65%] shrink-0 truncate text-ink-body hover:underline"
        href={development.url}
        rel="noreferrer"
        target="_blank"
      >
        {label}
      </a>
      <span className="min-w-0 truncate text-ink-muted text-xs">
        {development.kind === "pull" && pull?.state === "merged"
          ? "Merged"
          : development.repository}
      </span>
    </div>
  );
}

function SelectedPull({
  development,
}: {
  readonly development: WorkDevelopment;
}) {
  const pull = development.pulls.find(
    ({ id }) => id === development.selectedPullId
  );
  if (development.kind !== "branch" || !pull || development.selectionDisputed) {
    return null;
  }
  return (
    <div className="flex min-h-8 items-center gap-2 text-label">
      <span className="w-24 shrink-0 text-ink-muted text-xs">Pull request</span>
      <GitPullRequestIcon
        aria-hidden
        className="size-3.5 shrink-0 text-ink-muted"
      />
      <a
        className="min-w-0 truncate text-ink-body hover:underline"
        href={pull.url}
        rel="noreferrer"
        target="_blank"
      >
        #{pull.number}
      </a>
      {pull.state === "merged" && (
        <span className="text-ink-muted text-xs">Merged</span>
      )}
    </div>
  );
}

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
  const choices =
    development && canChoosePull(development) ? openPulls(development) : [];
  const actions = (
    <div className="flex shrink-0 items-center gap-2">
      <GithubPicker
        onPick={({ url }) => mutation.mutate({ kind: "link", url })}
      >
        <Button
          disabled={read.isPending || mutation.isPending}
          size="mail"
          variant="quiet"
        >
          {link ? "Change link" : "Link branch or PR"}
        </Button>
      </GithubPicker>
      {link && (
        <Button
          disabled={mutation.isPending}
          onClick={() =>
            mutation.mutate({ kind: "unlink", version: link.version })
          }
          size="mail"
          variant="quiet"
        >
          Unlink
        </Button>
      )}
    </div>
  );
  return (
    <section
      aria-label="GitHub"
      className="flex shrink-0 flex-col gap-1 px-5 pb-3"
    >
      <div className="flex h-7 items-center justify-between text-ink-muted text-xs leading-4">
        GitHub
        {link && actions}
      </div>
      <div className="flex min-h-8 items-center gap-2">
        {development && <VerifiedDevelopment development={development} />}
        {link?.kind === "unavailable" && (
          <span className="mr-auto text-ink-muted text-xs">
            GitHub access unavailable
          </span>
        )}
        {!link && actions}
      </div>
      {development && <SelectedPull development={development} />}
      {development && choices.length > 0 && (
        <fieldset
          aria-label="Choose a pull request to watch"
          className="flex flex-wrap gap-1.5"
        >
          {choices.map((pull) => (
            <Button
              disabled={mutation.isPending}
              key={pull.id}
              onClick={() =>
                mutation.mutate({
                  kind: "choose",
                  pullId: pull.id,
                  version: development.version,
                })
              }
              size="mail"
              variant="line"
            >
              Watch #{pull.number} into {pull.base}
            </Button>
          ))}
        </fieldset>
      )}
      {read.isError || mutation.isError ? (
        <p className="text-ink-muted text-xs" role="alert">
          {mutation.isError
            ? linkError(mutation.error)
            : "Couldn’t load the development link. Try again."}
        </p>
      ) : null}
      {link === null && (
        <TaskDevelopmentSuggestion
          conversationId={ref.conversationId}
          disabled={mutation.isPending}
          id={work.id}
          onConfirm={publish}
        />
      )}
      <TaskMergeRule
        detailFor={(enabled) => mergeDetail(enabled, link)}
        work={
          rule && rule.revision >= work.mergeRule.revision
            ? { ...work, mergeRule: rule }
            : work
        }
      />
    </section>
  );
}
