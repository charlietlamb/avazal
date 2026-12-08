import type { WorkItem } from "@avazal/schema/tasks/work";
import type {
  WorkDevelopment,
  WorkDevelopmentDetail,
} from "@avazal/schema/tasks/work-development";
import { PlusIcon } from "@phosphor-icons/react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useChatDirectory } from "@/components/chat/shell/chat-context";
import { GithubPicker } from "@/components/tasks/github/github-picker";
import {
  PANE_NOTE,
  PaneAction,
  PaneSection,
} from "@/components/tasks/pane/pane-section";
import {
  DevelopmentLink,
  PullChoices,
  SelectedPull,
} from "@/components/tasks/pane/task-development-rows";
import { TaskMergeRule } from "@/components/tasks/pane/task-merge-rule";
import { useTasksSelect } from "@/components/tasks/tasks-context";
import { INLINE_ERRORS } from "@/errors/error-policy";
import { hasStatus } from "@/lib/network/api";
import { useReadRecovery } from "@/lib/network/use-read-recovery";
import { TaskWriteBlocked } from "@/tasks/api/task-write-blocked";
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
}: {
  readonly busy: boolean;
  readonly link: WorkDevelopmentDetail | null | undefined;
  readonly onChange: (change: Change) => void;
}) {
  if (link) {
    return (
      <>
        <GithubPicker onPick={({ url }) => onChange({ kind: "link", url })}>
          <PaneAction disabled={busy}>Change</PaneAction>
        </GithubPicker>
        <PaneAction
          disabled={busy}
          onClick={() => onChange({ kind: "unlink", version: link.version })}
        >
          Unlink
        </PaneAction>
      </>
    );
  }
  return (
    <GithubPicker onPick={({ url }) => onChange({ kind: "link", url })}>
      <PaneAction disabled={busy}>
        <PlusIcon />
        Link branch or PR
      </PaneAction>
    </GithubPicker>
  );
}

export function TaskDevelopment({ work }: { readonly work: WorkItem }) {
  const ref = useTasksSelect((tasks) => tasks.source.ref);
  const { workspaceId } = useChatDirectory();
  const client = useQueryClient();
  const query = workDetailQuery(work.id, ref.conversationId);
  const read = useQuery({
    ...query,
    select: ({ development, automation }) => ({ development, automation }),
  });
  const recovery = useReadRecovery(read, query.queryKey);
  const readable = read.isSuccess && !recovery.accessLost;
  const link = recovery.accessLost ? undefined : read.data?.development;
  const rule = recovery.accessLost ? undefined : read.data?.automation;
  const development = isVerifiedDevelopment(link) ? link : null;
  const publish = (value: WorkDevelopment | null) => {
    if (client.getQueryState(query.queryKey)?.status === "error") {
      return;
    }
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
      if (client.getQueryState(query.queryKey)?.status !== "success") {
        throw new TaskWriteBlocked("DevelopmentNotLoaded");
      }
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
    onError: () => {
      if (client.getQueryState(query.queryKey)?.status !== "error") {
        return client.invalidateQueries({ queryKey: query.queryKey });
      }
    },
  });
  const choices =
    development && canChoosePull(development) ? openPulls(development) : [];
  return (
    <PaneSection
      action={
        read.isError ? (
          <PaneAction
            disabled={recovery.retryDisabled}
            onClick={recovery.retry}
          >
            {recovery.retryLabel}
          </PaneAction>
        ) : (
          <DevelopmentActions
            busy={!readable || mutation.isPending}
            link={link}
            onChange={(change) => {
              if (readable) {
                mutation.mutate(change);
              }
            }}
          />
        )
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
          disabled={!readable || mutation.isPending}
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
      {!recovery.accessLost && (
        <TaskMergeRule
          detailFor={(enabled) => mergeDetail(enabled, link)}
          disabled={!readable}
          work={
            rule && rule.revision >= work.mergeRule.revision
              ? { ...work, mergeRule: rule }
              : work
          }
        />
      )}
    </PaneSection>
  );
}
